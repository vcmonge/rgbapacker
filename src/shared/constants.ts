export const APP_NAME = 'RGBAPacker';

export const OUTPUT_CHANNELS = ['R', 'G', 'B', 'A'] as const;

export const DEBOUNCE_MS = 180;

export const DEFAULT_CONSTANT_PREVIEW_SIZE = 256;

export const SUPPORTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.tga'] as const;

export const DEFAULT_EXPORT_FILENAME = 'packed_texture.png';

export const ACCEPT_EXTENSIONS = SUPPORTED_EXTENSIONS.join(',');
