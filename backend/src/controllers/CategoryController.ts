import { Response } from 'express';
import crypto from 'crypto';
import { db } from '../db';
import { category, service } from '../db/schema';
import { eq, asc, sql } from 'drizzle-orm';
import { TenantRequest } from '../middleware/tenant';
import logger from '../config/logger';

class CategoryController {
    /**
     * Get all categories
     */
    async getAllCategories(req: TenantRequest, res: Response): Promise<void> {
        try {
            logger.info(`Fetching categories for tenant: ${req.tenantId}`);
            const categoriesList = await db.query.category.findMany({
                orderBy: [asc(category.displayOrder)],
                with: {
                    services: true,
                }
            });

            const categories = categoriesList.map(catItem => ({
                ...catItem,
                _count: {
                    services: catItem.services.length
                }
            }));

            logger.info(`Found ${categories.length} categories`);

            res.json({
                success: true,
                data: categories,
            });
        } catch (error: any) {
            logger.error('Get categories error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Create a new category
     */
    async createCategory(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { name, description, iconUrl, isActive } = req.body;

            // Generate slug
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
            const uniqueSlug = `${slug}-${Date.now()}`;

            const newId = crypto.randomUUID();
            const newCategory = {
                id: newId,
                name,
                slug: uniqueSlug,
                description: description || null,
                iconUrl: iconUrl || null,
                isActive: isActive !== undefined ? isActive : true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                displayOrder: 0,
            };

            await db.insert(category).values(newCategory);

            res.status(201).json({
                success: true,
                data: newCategory,
                message: 'Category created successfully',
            });
        } catch (error: any) {
            logger.error('Create category error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update a category
     */
    async updateCategory(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { name, description, iconUrl, isActive, displayOrder } = req.body;

            await db.update(category)
                .set({
                    name,
                    description,
                    iconUrl,
                    isActive,
                    displayOrder: displayOrder ? parseInt(displayOrder) : undefined,
                    updatedAt: new Date().toISOString(),
                })
                .where(eq(category.id, id));

            const updatedCategory = await db.query.category.findFirst({
                where: eq(category.id, id),
            });

            res.json({
                success: true,
                data: updatedCategory,
                message: 'Category updated successfully',
            });
        } catch (error: any) {
            logger.error('Update category error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Delete a category
     */
    async deleteCategory(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            // Check if category has services
            const servicesCountResult = await db.select({ count: sql<number>`count(*)` })
                .from(service)
                .where(eq(service.categoryId, id));
            const servicesCount = Number(servicesCountResult[0]?.count || 0);

            if (servicesCount > 0) {
                res.status(400).json({
                    success: false,
                    error: 'Cannot delete category with associated services',
                });
                return;
            }

            await db.delete(category).where(eq(category.id, id));

            res.json({
                success: true,
                message: 'Category deleted successfully',
            });
        } catch (error: any) {
            logger.error('Delete category error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
}

export default new CategoryController();
