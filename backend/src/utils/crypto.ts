import crypto from 'crypto';

/**
 * Generate HMAC SHA-256 signature for webhook verification
 */
export const generateSignature = (payload: string, secret: string): string => {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
};

/**
 * Verify HMAC SHA-256 signature
 */
export const verifySignature = (payload: string, signature: string, secret: string): boolean => {
    const expectedSignature = generateSignature(payload, secret);
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
};

/**
 * Generate a random API key
 */
export const generateApiKey = (): string => {
    return crypto.randomBytes(32).toString('hex');
};

/**
 * Hash a password using bcrypt
 */
import bcrypt from 'bcryptjs';

export const hashPassword = async (password: string): Promise<string> => {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
};

/**
 * Compare password with hash
 */
export const comparePassword = async (password: string, hash: string): Promise<boolean> => {
    return bcrypt.compare(password, hash);
};

/**
 * Generate a random string
 */
export const generateRandomString = (length: number): string => {
    return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
};

const ENCRYPTION_KEY = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production';
const getKey = () => {
    const key = Buffer.from(ENCRYPTION_KEY);
    if (key.length === 32) return key;
    const newKey = Buffer.alloc(32);
    key.copy(newKey);
    return newKey;
};

const IV_LENGTH = 16;

/**
 * Encrypt a password string securely using AES-256-CBC
 */
export const encryptPassword = (text: string): string => {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', getKey(), iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
};

/**
 * Decrypt an AES-256-CBC encrypted password string
 */
export const decryptPassword = (text: string): string => {
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift()!, 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', getKey(), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
};
