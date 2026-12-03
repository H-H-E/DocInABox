import pinned from '../data/model-catalog.json';

/** Official Hugging Face metadata verified 2026-12-03. No model weights or credentials are bundled. */
export interface ModelSpec {
  id: string;
  repository: string;
  revision: string;
  filename: string;
  bytes: number;
  sha256: string;
  downloadUrl: string;
  pageUrl: string;
  termsUrl: string;
}

export const MEDGEMMA: Readonly<ModelSpec> = Object.freeze({ ...pinned });
