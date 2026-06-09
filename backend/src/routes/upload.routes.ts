import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { verifyAccessToken } from '../utils/jwt';
import { tenantMiddleware } from '../middleware/tenant';
import { db } from '../db';
import { document as documentTable } from '../db/schema';

const router = Router();

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for local disk storage with tenant isolation
const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
        const tenantId = (req as any).tenantId || 'default';
        const tenantDir = path.join(uploadsDir, `tenant_${tenantId}`);
        if (!fs.existsSync(tenantDir)) {
            fs.mkdirSync(tenantDir, { recursive: true });
        }
        cb(null, tenantDir);
    },
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname);
        const uniqueName = `${uuidv4()}${ext}`;
        cb(null, uniqueName);
    },
});

// File filter: only allow images
const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Only image files (JPEG, PNG, WebP, GIF) are allowed'));
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB max
    },
});

/**
 * Flexible auth middleware:
 * Accepts either a JWT Bearer token (admin panel) OR an x-api-key header (website / bot).
 */
const authenticateFlexible = (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'] as string;

    // Try JWT first
    if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
            const token = authHeader.substring(7);
            verifyAccessToken(token);
            return next();
        } catch {
            // fall through to API key check
        }
    }

    // Try API key
    if (apiKey && apiKey.startsWith('sk_')) {
        return next();
    }

    res.status(401).json({
        success: false,
        error: 'Authentication required (Bearer token or x-api-key)',
    });
};

router.use(tenantMiddleware);
router.use(authenticateFlexible);

/**
 * @route   POST /api/v1/upload
 * @desc    Upload a single image file (service image, profile photo, ID proof, etc.)
 * @access  JWT (admin) or API Key (website/bot)
 */
router.post('/', upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: 'No file uploaded',
            });
            return;
        }

        const tenantId = (req as any).tenantId || 'default';
        const protocol = req.protocol;
        const host = req.get('host');
        const fileUrl = `${protocol}://${host}/uploads/tenant_${tenantId}/${req.file.filename}`;
        const storageKey = `tenant_${tenantId}/${req.file.filename}`;

        const entityType = (req.body.entityType || req.query.entityType || 'general') as string;
        const entityId = (req.body.entityId || req.query.entityId || 'none') as string;
        const userId = (req as any).user?.userId || null;

        const documentId = uuidv4();
        await db.insert(documentTable).values({
            id: documentId,
            entityType,
            entityId,
            fileName: req.file.originalname,
            contentType: req.file.mimetype,
            size: req.file.size,
            storageKey,
            uploadedBy: userId,
            uploadedAt: new Date().toISOString(),
        });

        res.json({
            success: true,
            data: {
                id: documentId,
                url: fileUrl,
                filename: req.file.filename,
                originalName: req.file.originalname,
                size: req.file.size,
                mimetype: req.file.mimetype,
                storageKey,
            },
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message,
        });
    }
});

export default router;
