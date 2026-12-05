import { Injectable } from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { containsSearchQuery } from '../../database/search-query';
import type {
  ArticleDto,
  ArticleListDto,
  ArticleListResult,
  CreateArticleDto,
  UpdateArticleDto,
} from './article.types';

@Injectable()
export class ArticleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    filters: { category_id?: number; status?: string; statuses?: string[]; q?: string },
    skip: number,
    take: number,
  ): Promise<ArticleListResult> {
    const search = containsSearchQuery(filters.q);
    const where: Prisma.ArticleWhereInput = {
      deleted_at: null,
      ...(filters.status !== undefined && { status: filters.status }),
      ...(filters.statuses !== undefined && { status: { in: filters.statuses } }),
      ...(filters.category_id !== undefined && { category_id: filters.category_id }),
      ...(search && {
        OR: [
          { title_en: search },
          { title_vi: search },
        ],
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.article.findMany({
        select: {
          category: { select: { id: true, name_en: true, name_vi: true } },
          cover_image_url: true,
          creator: { select: { id: true, username: true } },
          id: true,
          published_at: true,
          slug: true,
          status: true,
          title_en: true,
          title_vi: true,
        },
        orderBy: [{ published_at: 'desc' }, { created_at: 'desc' }],
        skip,
        take,
        where,
      }),
      this.prisma.article.count({ where }),
    ]);

    return {
      items: items.map(
        (a): ArticleListDto => ({
          category: a.category ? { id: a.category.id, name_vi: a.category.name_vi, name_en: a.category.name_en } : null,
          cover_image_url: a.cover_image_url,
          creator: { id: a.creator.id, username: a.creator.username },
          id: a.id,
          published_at: a.published_at?.toISOString() ?? null,
          slug: a.slug,
          status: a.status,
          title_en: a.title_en,
          title_vi: a.title_vi,
        }),
      ),
      total,
    };
  }

  async findBySlug(slug: string): Promise<ArticleDto | null> {
    const a = await this.prisma.article.findUnique({
      include: {
        category: { select: { id: true, name_en: true, name_vi: true } },
        creator: { select: { id: true, username: true } },
      },
      where: { slug, deleted_at: null },
    });

    if (!a) return null;

    return {
      category: a.category ? { id: a.category.id, name_vi: a.category.name_vi, name_en: a.category.name_en } : null,
      content_markdown_en: a.content_markdown_en,
      content_markdown_vi: a.content_markdown_vi,
      cover_image_url: a.cover_image_url,
      created_at: a.created_at.toISOString(),
      creator: { id: a.creator.id, username: a.creator.username },
      id: a.id,
      published_at: a.published_at?.toISOString() ?? null,
      slug: a.slug,
      status: a.status,
      title_en: a.title_en,
      title_vi: a.title_vi,
      updated_at: a.updated_at.toISOString(),
    };
  }

  async create(dto: CreateArticleDto, creatorId: string): Promise<ArticleDto> {
    const a = await this.prisma.article.create({
      data: {
        category_id: dto.category_id,
        content_markdown_en: dto.content_markdown_en,
        content_markdown_vi: dto.content_markdown_vi,
        cover_image_url: dto.cover_image_url,
        created_by: creatorId,
        slug: dto.slug,
        title_en: dto.title_en,
        title_vi: dto.title_vi,
      },
      include: { category: true, creator: true },
    });

    return {
      category: a.category ? { id: a.category.id, name_vi: a.category.name_vi, name_en: a.category.name_en } : null,
      content_markdown_en: a.content_markdown_en,
      content_markdown_vi: a.content_markdown_vi,
      cover_image_url: a.cover_image_url,
      created_at: a.created_at.toISOString(),
      creator: { id: a.creator.id, username: a.creator.username },
      id: a.id,
      published_at: a.published_at?.toISOString() ?? null,
      slug: a.slug,
      status: a.status,
      title_en: a.title_en,
      title_vi: a.title_vi,
      updated_at: a.updated_at.toISOString(),
    };
  }

  async update(slug: string, dto: UpdateArticleDto): Promise<ArticleDto | null> {
    const a = await this.prisma.article.update({
      data: {
        ...dto,
        ...((dto.status === 'published' || dto.status === 'internal') && { published_at: new Date() }),
      },
      include: { category: true, creator: true },
      where: { slug },
    });

    return {
      category: a.category ? { id: a.category.id, name_vi: a.category.name_vi, name_en: a.category.name_en } : null,
      content_markdown_en: a.content_markdown_en,
      content_markdown_vi: a.content_markdown_vi,
      cover_image_url: a.cover_image_url,
      created_at: a.created_at.toISOString(),
      creator: { id: a.creator.id, username: a.creator.username },
      id: a.id,
      published_at: a.published_at?.toISOString() ?? null,
      slug: a.slug,
      status: a.status,
      title_en: a.title_en,
      title_vi: a.title_vi,
      updated_at: a.updated_at.toISOString(),
    };
  }

  async delete(slug: string): Promise<void> {
    await this.prisma.article.update({
      data: { deleted_at: new Date() },
      where: { slug },
    });
  }

  async findCategories(): Promise<{ id: number; name_vi: string; name_en: string; description_vi: string | null; description_en: string | null }[]> {
    return this.prisma.articleCategory.findMany({
      orderBy: { name_en: 'asc' },
    });
  }
}
