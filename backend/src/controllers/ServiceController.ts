import { Response } from 'express';
import crypto from 'crypto';
import { db } from '../db';
import { service, addon } from '../db/schema';
import { eq, asc } from 'drizzle-orm';
import { TenantRequest } from '../middleware/tenant';
import logger from '../config/logger';
import WebSocketService from '../services/WebSocketService';

class ServiceController {
    /**
     * Get all services for a tenant
     */
    async getAllServices(_req: TenantRequest, res: Response): Promise<void> {
        try {
            const services = await db.query.service.findMany({
                with: {
                    category: true,
                    addons: true,
                },
                orderBy: [asc(service.displayOrder)],
            });

            res.json({
                success: true,
                data: services,
            });
        } catch (error: any) {
            logger.error('Get services error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Create a new service
     */
    async createService(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { name, description, categoryId, basePrice, baseDuration, hourlyRate, requiresDeposit, depositAmount, imageUrl, addons, bufferTime } = req.body;

            // Generate slug
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
            const uniqueSlug = `${slug}-${Date.now()}`; // Ensure uniqueness

            const newServiceId = crypto.randomUUID();

            await db.transaction(async (tx) => {
                await tx.insert(service).values({
                    id: newServiceId,
                    name,
                    slug: uniqueSlug,
                    description: description || null,
                    categoryId,
                    basePrice: parseFloat(basePrice),
                    baseDuration: parseInt(baseDuration),
                    bufferTime: bufferTime ? parseInt(bufferTime) : 0,
                    hourlyRate: parseFloat(hourlyRate || 0),
                    requiresDeposit: requiresDeposit || false,
                    depositAmount: parseFloat(depositAmount || 0),
                    imageUrl: imageUrl || null,
                    isActive: true,
                    updatedAt: new Date().toISOString(),
                });

                if (addons && addons.length > 0) {
                    await tx.insert(addon).values(
                        addons.map((add: any) => {
                            const parsedDuration = parseInt(add.duration || 0);
                            if (isNaN(parsedDuration) || parsedDuration < 0 || parsedDuration > 480) {
                                throw new Error(`Extension duration must be an integer between 0 and 480 minutes.`);
                            }
                            return {
                                id: crypto.randomUUID(),
                                serviceId: newServiceId,
                                name: add.name,
                                price: parseFloat(add.price),
                                duration: parsedDuration,
                                isActive: true,
                                updatedAt: new Date().toISOString(),
                            };
                        })
                    );
                }
            });

            const serviceRecord = await db.query.service.findFirst({
                where: eq(service.id, newServiceId),
                with: {
                    addons: true
                }
            });

            if (!serviceRecord) {
                throw new Error('Failed to retrieve newly created service');
            }

            res.status(201).json({
                success: true,
                data: serviceRecord,
                message: 'Service created successfully',
            });

            // Notify all connected technician clients about the new service
            WebSocketService.broadcast({
                event: 'NEW_SERVICE_ADDED',
                data: {
                    id: serviceRecord.id,
                    name: serviceRecord.name,
                    description: serviceRecord.description,
                    basePrice: serviceRecord.basePrice,
                    tenantId: req.tenantId!,
                }
            });

        } catch (error: any) {
            logger.error('Create service error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update a service
     */
    async updateService(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { name, description, categoryId, basePrice, baseDuration, hourlyRate, requiresDeposit, depositAmount, imageUrl, isActive, addons, bufferTime } = req.body;

            await db.transaction(async (tx) => {
                await tx.update(service)
                    .set({
                        name,
                        description,
                        categoryId,
                        basePrice: basePrice ? parseFloat(basePrice) : undefined,
                        baseDuration: baseDuration ? parseInt(baseDuration) : undefined,
                        bufferTime: bufferTime !== undefined ? parseInt(bufferTime) : undefined,
                        hourlyRate: hourlyRate ? parseFloat(hourlyRate) : undefined,
                        requiresDeposit,
                        depositAmount: depositAmount ? parseFloat(depositAmount) : undefined,
                        imageUrl,
                        isActive,
                        updatedAt: new Date().toISOString(),
                    })
                    .where(eq(service.id, id));

                // Delete old addons
                await tx.delete(addon).where(eq(addon.serviceId, id));

                // Insert new addons
                if (addons && addons.length > 0) {
                    await tx.insert(addon).values(
                        addons.map((add: any) => {
                            const parsedDuration = parseInt(add.duration || 0);
                            if (isNaN(parsedDuration) || parsedDuration < 0 || parsedDuration > 480) {
                                throw new Error(`Extension duration must be an integer between 0 and 480 minutes.`);
                            }
                            return {
                                id: crypto.randomUUID(),
                                serviceId: id,
                                name: add.name,
                                price: parseFloat(add.price),
                                duration: parsedDuration,
                                isActive: true,
                                updatedAt: new Date().toISOString(),
                            };
                        })
                    );
                }
            });

            const serviceRecord = await db.query.service.findFirst({
                where: eq(service.id, id),
                with: {
                    addons: true
                }
            });

            res.json({
                success: true,
                data: serviceRecord,
                message: 'Service updated successfully',
            });
        } catch (error: any) {
            logger.error('Update service error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Delete a service
     */
    async deleteService(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            await db.delete(service).where(eq(service.id, id));

            res.json({
                success: true,
                message: 'Service deleted successfully',
            });
        } catch (error: any) {
            logger.error('Delete service error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
}

export default new ServiceController();
