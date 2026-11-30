/**
 * Módulo de importadores de esquemas externos (Etapa 5).
 * Contrato preparado para importación de PDF/imagen multipágina con revisión humana y puntuación de confianza.
 */

import type { Project, Sheet } from '../core/types';

export interface DetectedSymbol {
  boundingBox: { x: number; y: number; width: number; height: number };
  pageNumber: number;
  candidateDefinitionId: string;
  ocrRefDes?: string;
  ocrValue?: string;
  confidence: number; // 0..1
}

export interface DetectedConnection {
  pageNumber: number;
  points: { x: number; y: number }[];
  offPageConnectorName?: string;
  confidence: number;
}

export interface SchematicImportResult {
  project: Project;
  sheets: Sheet[];
  detectedSymbols: DetectedSymbol[];
  detectedConnections: DetectedConnection[];
  overallConfidence: number;
  warnings: string[];
  requiresHumanReview: boolean;
}

export interface SchematicImporter {
  readonly id: string;
  readonly supportedMimeTypes: string[];
  readonly stage: number;
  importFile(file: File | ArrayBuffer): Promise<SchematicImportResult>;
}

export class PdfSchematicImporterPlaceholder implements SchematicImporter {
  readonly id = 'pdf-schematic-importer';
  readonly supportedMimeTypes = ['application/pdf', 'image/png', 'image/jpeg'];
  readonly stage = 5;

  async importFile(): Promise<SchematicImportResult> {
    throw new Error(
      'La importación de esquemas PDF/imagen multipágina está planificada para la Etapa 5.'
    );
  }
}
