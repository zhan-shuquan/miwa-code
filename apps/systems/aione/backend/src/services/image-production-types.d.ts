export interface ImageAsset {
  id: string;
  filename: string;
  sha256: string;
  size: number;
  width: number;
  height: number;
  mime: string;
  imageType: string;
  skuIds: string[];
  order: number;
}
export interface ImageScan {
  itemCode: string;
  bindingId: string;
  folder: string;
  location: "local" | "legacy";
  checkedAt: string;
  complete: true;
  skus: { id: string; name: string }[];
  assets: ImageAsset[];
  ruleVersion: string;
  generation?: string;
  unavailable?: boolean;
}
export interface Confirmation {
  key: string;
  actor: string;
  at: string;
  adopted?: boolean;
}
export interface ProductionState {
  mode?: "unset" | "manual" | "automatic";
  version?: number;
  scan?: ImageScan;
  confirmations?: Record<string, Confirmation>;
}
export interface SyncState {
  mappingConflict?: boolean;
  stale?: boolean;
  connection?: string;
}
export interface ConfirmationRequest {
  id: string;
  sha256: string;
  key: string;
}
