/**
 * Puente local Online CircuitMay <-> STEP 7 / TIA Portal / PLCSIM / PLC físico.
 * Servidor WebSocket RFC 6455 en Node.js puro (sin dependencias obligatorias para mock_s7 y modbus_tcp).
 *
 * Drivers soportados:
 *  - mock_s7:    Simulador S7-400 virtual local para probar el protocolo Online sin STEP 7/TIA Portal.
 *  - s7comm:     Puerto 102 (ISO-on-TCP) mediante `nodes7` hacia PLC físico S7-300/400/1200/1500 o PLCSIM + NetToPLCsim.
 *  - modbus_tcp: Cliente Modbus TCP nativo con `node:net` (MB_SERVER en TIA Portal / STEP 7).
 *  - opcua:      Cliente OPC UA (opcional `node-opcua-client`) para S7-1200/1500 / PLCSIM Advanced.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import net from 'node:net';

const PORT = Number(process.env.PLC_BRIDGE_PORT || 8765);
const HOST = process.env.PLC_BRIDGE_HOST || '127.0.0.1';

// Codifica un frame WebSocket de texto (RFC 6455, servidor -> cliente sin máscara)
function encodeWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendWsJson(socket, obj) {
  if (!socket.destroyed && socket.writable) {
    socket.write(encodeWsFrame(JSON.stringify(obj)));
  }
}

// Decodifica uno o más frames WebSocket del buffer entrante
function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const first = buffer[offset];
    const second = buffer[offset + 1];
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let payloadLen = second & 0x7f;
    let headerLen = 2;

    if (payloadLen === 126) {
      if (offset + 4 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(offset + 2);
      headerLen = 4;
    } else if (payloadLen === 127) {
      if (offset + 10 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(offset + 2));
      headerLen = 10;
    }

    const maskLen = masked ? 4 : 0;
    const totalLen = headerLen + maskLen + payloadLen;
    if (offset + totalLen > buffer.length) break;

    const dataStart = offset + headerLen + maskLen;
    const payload = Buffer.alloc(payloadLen);
    if (masked) {
      const mask = buffer.subarray(offset + headerLen, offset + headerLen + 4);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = buffer[dataStart + i] ^ mask[i % 4];
      }
    } else {
      buffer.copy(payload, 0, dataStart, dataStart + payloadLen);
    }

    messages.push({ opcode, payload });
    offset += totalLen;
  }
  return { messages, remaining: buffer.subarray(offset) };
}

function convAddressToNodeS7(addr) {
  const a = String(addr || '').trim().toUpperCase().replace(/^%/, '');
  if (/^IW\d+$/.test(a)) return `IW${a.slice(2)}`;
  if (/^QW\d+$/.test(a)) return `QW${a.slice(2)}`;
  if (/^MW\d+$/.test(a)) return `MW${a.slice(2)}`;
  return a;
}

class ModbusTcpClient {
  constructor(host, port) {
    this.host = host;
    this.port = port || 502;
    this.socket = null;
    this.txId = 1;
    this.connected = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: this.host, port: this.port }, () => {
        this.connected = true;
        resolve();
      });
      sock.setTimeout(3000);
      sock.on('error', (err) => {
        this.connected = false;
        reject(err);
      });
      sock.on('close', () => {
        this.connected = false;
      });
      this.socket = sock;
    });
  }

  close() {
    this.connected = false;
    this.socket?.destroy();
    this.socket = null;
  }

  request(pdu) {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.connected) {
        reject(new Error('Modbus TCP desconectado'));
        return;
      }
      const tx = (this.txId = (this.txId % 65000) + 1);
      const mbap = Buffer.alloc(7);
      mbap.writeUInt16BE(tx, 0);
      mbap.writeUInt16BE(0, 2);
      mbap.writeUInt16BE(pdu.length + 1, 4);
      mbap[6] = 1; // Unit ID

      const onData = (chunk) => {
        cleanup();
        resolve(chunk);
      };
      const onErr = (err) => {
        cleanup();
        reject(err);
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Timeout Modbus TCP'));
      }, 1500);
      const cleanup = () => {
        clearTimeout(timer);
        this.socket?.off('data', onData);
        this.socket?.off('error', onErr);
      };
      this.socket.once('data', onData);
      this.socket.once('error', onErr);
      this.socket.write(Buffer.concat([mbap, pdu]));
    });
  }

  async writeSingleCoil(addr, value) {
    const pdu = Buffer.alloc(5);
    pdu[0] = 0x05;
    pdu.writeUInt16BE(addr, 1);
    pdu.writeUInt16BE(value ? 0xff00 : 0x0000, 3);
    await this.request(pdu);
  }

  async writeSingleRegister(addr, value) {
    const pdu = Buffer.alloc(5);
    pdu[0] = 0x06;
    pdu.writeUInt16BE(addr, 1);
    pdu.writeInt16BE(Math.max(-32768, Math.min(32767, Math.round(value))), 3);
    await this.request(pdu);
  }

  async readCoils(start, count) {
    const pdu = Buffer.alloc(5);
    pdu[0] = 0x01;
    pdu.writeUInt16BE(start, 1);
    pdu.writeUInt16BE(count, 3);
    const resp = await this.request(pdu);
    const out = [];
    const bytes = resp.subarray(9);
    for (let i = 0; i < count; i++) {
      const b = bytes[Math.floor(i / 8)] ?? 0;
      out.push(((b >> (i % 8)) & 1) === 1);
    }
    return out;
  }

  async readHoldingRegisters(start, count) {
    const pdu = Buffer.alloc(5);
    pdu[0] = 0x03;
    pdu.writeUInt16BE(start, 1);
    pdu.writeUInt16BE(count, 3);
    const resp = await this.request(pdu);
    const out = [];
    const data = resp.subarray(9);
    for (let i = 0; i < count; i++) {
      out.push(data.readInt16BE(i * 2));
    }
    return out;
  }
}

class PlcBridgeSession {
  constructor(ws, plcId) {
    this.ws = ws;
    this.plcId = plcId;
    this.driver = 'mock_s7';
    this.connected = false;
    this.cpuRun = true;
    this.mockLatchQ0 = false;
    this.s7Conn = null;
    this.modbus = null;
    this.opcSession = null;
    this.opcClient = null;
    this.addresses = [];
  }

  async connect(cfg) {
    await this.disconnect();
    this.driver = cfg.driver || 'mock_s7';
    this.addresses = Array.isArray(cfg.addresses) ? cfg.addresses : [];

    if (this.driver === 'mock_s7') {
      this.connected = true;
      this.cpuRun = true;
      sendWsJson(this.ws, {
        type: 'STATUS',
        plcId: this.plcId,
        connected: true,
        driver: 'mock_s7',
        cpuRun: true,
        message: 'Conectado a Simulador S7-400 virtual local (modo prueba).',
      });
      return;
    }

    if (this.driver === 's7comm') {
      try {
        const mod = await import('nodes7');
        const NodeS7 = mod.default || mod;
        const conn = new NodeS7();
        await new Promise((resolve, reject) => {
          conn.initiateConnection(
            {
              port: Number(cfg.port || 102),
              host: cfg.host || '127.0.0.1',
              rack: Number(cfg.rack ?? 0),
              slot: Number(cfg.slot ?? 2),
              debug: false,
            },
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });
        conn.setTranslationCB((tag) => convAddressToNodeS7(tag));
        const readAddrs = this.addresses.filter((a) => /^Q/i.test(a));
        if (readAddrs.length > 0) conn.addItems(readAddrs);
        this.s7Conn = conn;
        this.connected = true;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: true,
          driver: 's7comm',
          cpuRun: true,
          message: `Conectado vía S7comm a ${cfg.host}:${cfg.port || 102} (Rack ${cfg.rack ?? 0}, Slot ${cfg.slot ?? 2}).`,
        });
      } catch (err) {
        const msg =
          err && err.code === 'ERR_MODULE_NOT_FOUND'
            ? 'Falta el paquete opcional "nodes7". Ejecuta: cd tools/plc-bridge && npm install'
            : `Error S7comm: ${err?.message || err}`;
        this.connected = false;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: false,
          driver: 's7comm',
          cpuRun: false,
          message: msg,
        });
      }
      return;
    }

    if (this.driver === 'modbus_tcp') {
      try {
        const client = new ModbusTcpClient(cfg.host || '127.0.0.1', Number(cfg.port || 502));
        await client.connect();
        this.modbus = client;
        this.connected = true;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: true,
          driver: 'modbus_tcp',
          cpuRun: true,
          message: `Conectado vía Modbus TCP a ${cfg.host}:${cfg.port || 502}.`,
        });
      } catch (err) {
        this.connected = false;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: false,
          driver: 'modbus_tcp',
          cpuRun: false,
          message: `Error Modbus TCP: ${err?.message || err}`,
        });
      }
      return;
    }

    if (this.driver === 'opcua') {
      try {
        const opcua = await import('node-opcua-client');
        const client = opcua.OPCUAClient.create({ endpointMustExist: false });
        const endpoint = `opc.tcp://${cfg.host || '127.0.0.1'}:${Number(cfg.port || 4840)}`;
        await client.connect(endpoint);
        const session = await client.createSession();
        this.opcClient = client;
        this.opcSession = session;
        this.connected = true;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: true,
          driver: 'opcua',
          cpuRun: true,
          message: `Conectado vía OPC UA a ${endpoint}.`,
        });
      } catch (err) {
        const msg =
          err && err.code === 'ERR_MODULE_NOT_FOUND'
            ? 'Falta el paquete opcional "node-opcua-client". Ejecuta: cd tools/plc-bridge && npm install node-opcua-client'
            : `Error OPC UA: ${err?.message || err}`;
        this.connected = false;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: false,
          driver: 'opcua',
          cpuRun: false,
          message: msg,
        });
      }
    }
  }

  async syncInputs(msg) {
    if (!this.connected) return;
    const I = msg.I || {};
    const IW = msg.IW || {};

    if (this.driver === 'mock_s7') {
      // Lógica S7-400 virtual: marcha/paro en I0.0/I0.1 + alarma analógica IW256 > 13824 (50%)
      const start = Boolean(I['I0.0']);
      const stop = Boolean(I['I0.1']);
      this.mockLatchQ0 = (start || this.mockLatchQ0) && !stop;
      const aiPrimary = Number(IW['IW256'] ?? IW['IW64'] ?? 0);
      const q1 = aiPrimary > 13824;
      sendWsJson(this.ws, {
        type: 'OUTPUTS',
        plcId: this.plcId,
        Q: { 'Q0.0': this.mockLatchQ0, 'Q0.1': q1 },
        QW: { QW256: Math.max(0, aiPrimary), QW80: Math.max(0, aiPrimary) },
        cpuRun: this.cpuRun,
        tsEcho: msg.ts,
      });
      return;
    }

    if (this.driver === 's7comm' && this.s7Conn) {
      try {
        const writeKeys = [];
        const writeVals = [];
        for (const [k, v] of Object.entries(I)) {
          writeKeys.push(k);
          writeVals.push(Boolean(v));
        }
        for (const [k, v] of Object.entries(IW)) {
          writeKeys.push(k);
          writeVals.push(Math.round(Number(v)));
        }
        if (writeKeys.length > 0) {
          await new Promise((res) => this.s7Conn.writeItems(writeKeys, writeVals, () => res()));
        }
        const values = await new Promise((res, rej) =>
          this.s7Conn.readAllItems((err, vals) => (err ? rej(err) : res(vals || {})))
        );
        const Q = {};
        const QW = {};
        for (const [k, v] of Object.entries(values)) {
          if (/^QW\d+$/i.test(k)) QW[k.toUpperCase()] = Number(v) || 0;
          else if (/^Q\d+\.\d+$/i.test(k)) Q[k.toUpperCase()] = Boolean(v);
        }
        sendWsJson(this.ws, {
          type: 'OUTPUTS',
          plcId: this.plcId,
          Q,
          QW,
          cpuRun: true,
          tsEcho: msg.ts,
        });
      } catch (err) {
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: false,
          driver: 's7comm',
          cpuRun: false,
          message: `Lectura S7comm fallida: ${err?.message || err}`,
        });
        this.connected = false;
      }
      return;
    }

    if (this.driver === 'modbus_tcp' && this.modbus) {
      try {
        let bitIdx = 0;
        for (const [, val] of Object.entries(I)) {
          await this.modbus.writeSingleCoil(bitIdx++, Boolean(val));
        }
        let regIdx = 0;
        for (const [, val] of Object.entries(IW)) {
          await this.modbus.writeSingleRegister(regIdx++, Number(val));
        }
        const qBits = await this.modbus.readCoils(100, 8);
        const qwRegs = await this.modbus.readHoldingRegisters(100, 4);
        const Q = {};
        qBits.forEach((b, idx) => {
          Q[`Q0.${idx}`] = b;
        });
        const QW = {
          QW80: qwRegs[0] ?? 0,
          QW82: qwRegs[1] ?? 0,
          QW256: qwRegs[0] ?? 0,
          QW258: qwRegs[1] ?? 0,
        };
        sendWsJson(this.ws, {
          type: 'OUTPUTS',
          plcId: this.plcId,
          Q,
          QW,
          cpuRun: true,
          tsEcho: msg.ts,
        });
      } catch (err) {
        this.connected = false;
        sendWsJson(this.ws, {
          type: 'STATUS',
          plcId: this.plcId,
          connected: false,
          driver: 'modbus_tcp',
          cpuRun: false,
          message: `Modbus TCP desconectado: ${err?.message || err}`,
        });
      }
    }
  }

  async disconnect() {
    this.connected = false;
    if (this.s7Conn) {
      try {
        this.s7Conn.dropConnection(() => {});
      } catch {
        // ignore
      }
      this.s7Conn = null;
    }
    if (this.modbus) {
      this.modbus.close();
      this.modbus = null;
    }
    if (this.opcSession || this.opcClient) {
      try {
        await this.opcSession?.close();
        await this.opcClient?.disconnect();
      } catch {
        // ignore
      }
      this.opcSession = null;
      this.opcClient = null;
    }
  }
}

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      service: 'CircuitMay PLC Online Bridge',
      wsUrl: `ws://${HOST}:${PORT}`,
      drivers: ['mock_s7', 's7comm', 'modbus_tcp', 'opcua'],
    })
  );
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n')
  );

  const sessions = new Map();
  let rxBuf = Buffer.alloc(0);

  socket.on('data', async (chunk) => {
    rxBuf = Buffer.concat([rxBuf, chunk]);
    const { messages, remaining } = decodeWsFrames(rxBuf);
    rxBuf = remaining;

    for (const frame of messages) {
      if (frame.opcode === 0x8) {
        socket.end();
        return;
      }
      if (frame.opcode === 0x9) {
        // Pong
        const pong = Buffer.from(frame.payload);
        socket.write(Buffer.concat([Buffer.from([0x8a, pong.length]), pong]));
        continue;
      }
      if (frame.opcode !== 0x1) continue;

      try {
        const msg = JSON.parse(frame.payload.toString('utf8'));
        const plcId = String(msg.plcId || 'default');
        let session = sessions.get(plcId);
        if (!session) {
          session = new PlcBridgeSession(socket, plcId);
          sessions.set(plcId, session);
        }

        if (msg.type === 'CONNECT') {
          await session.connect(msg);
        } else if (msg.type === 'SYNC_INPUTS') {
          await session.syncInputs(msg);
        } else if (msg.type === 'DISCONNECT') {
          await session.disconnect();
          sendWsJson(socket, {
            type: 'STATUS',
            plcId,
            connected: false,
            driver: session.driver,
            cpuRun: false,
            message: 'Sesión desconectada por el usuario.',
          });
        }
      } catch (err) {
        console.error('[PLC Bridge] Mensaje inválido:', err);
      }
    }
  });

  socket.on('close', () => {
    for (const s of sessions.values()) {
      void s.disconnect();
    }
    sessions.clear();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[CircuitMay PLC Bridge] Escuchando en ws://${HOST}:${PORT}`);
  console.log('Drivers disponibles: mock_s7, modbus_tcp (nativos), s7comm (nodes7), opcua (node-opcua-client)');
});
