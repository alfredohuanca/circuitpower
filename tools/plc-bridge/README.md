# Puente Local Online de CircuitMay para STEP 7 y TIA Portal

Este servicio ligero conecta los circuitos eléctricos simulados en **CircuitMay** (navegador) con **STEP 7 / PLCSIM / NetToPLCsim / TIA Portal / PLCSIM Advanced / PLCs Siemens reales (S7-400, S7-300, S7-1200, S7-1500)**.

## Uso rápido sin instalar nada (Simulador S7-400 de prueba + Modbus TCP)

Desde la raíz del proyecto:

```bash
npm run bridge
```

El puente quedará escuchando en `ws://127.0.0.1:8765`.
En CircuitMay, abre el IDE del PLC → pestaña **Online (STEP 7 / TIA Portal)**, elige **Simulador S7 de prueba (mock_s7)** y pulsa **Conectar**.

## Habilitar S7comm real (S7-400, S7-300, S7-1200, S7-1500 y PLCSIM + NetToPLCsim)

```bash
cd tools/plc-bridge
npm install
npm start
```

Consulta la guía completa paso a paso en [docs/guia_plc_siemens_step7_tia_portal.md](../../docs/guia_plc_siemens_step7_tia_portal.md).
