/**
 * Max size of the images uploaded from the panels. Shared by the server check
 * (lib/storage/upload-image.ts) and the forms, which reject bigger files before
 * sending them. `serverActions.bodySizeLimit` in next.config.mjs must stay above it.
 */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
