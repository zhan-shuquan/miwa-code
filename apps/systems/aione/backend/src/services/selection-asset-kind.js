// Roles share the existing attachment store and access checks, not product identity.
export const auxiliaryIds = record => record.selection_workspace.auxiliaryAssetIds || [];
export const sampleIds = record => record.selection_workspace.sampleAssetIds || [];
export const assetKind = (record, id) => (record.selection_workspace.reportAssetIds||[]).includes(id) ? 'report' : sampleIds(record).includes(id) ? 'sample' : (record.selection_workspace.sampleArchivedAssetIds||[]).includes(id) ? 'sample-history' : auxiliaryIds(record).includes(id) ? 'auxiliary'
  : (record.selection_workspace.researchAssetIds || []).includes(id) ? 'market' : 'product';
