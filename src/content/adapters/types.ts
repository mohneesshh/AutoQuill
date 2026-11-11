// ============================================================
// AutoQuill — Form Adapters: Types & Contract
// ============================================================
import { FormAdapter, FieldDescriptor } from '../../types';

export type { FormAdapter, FieldDescriptor };

export interface ScanResult {
  adapterId: string;
  fields: FieldDescriptor[];
}
