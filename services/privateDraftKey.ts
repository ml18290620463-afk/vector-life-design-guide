export const PRIVATE_DRAFT_KEY = 'vector:now:draft:v2';

export const FUTURE_DRAFT_KEY = 'vector:future:drafts:v1';

export const supplementDraftKey = (entryId: string) => `past-supplement-draft:${entryId}`;
