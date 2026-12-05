import { Injectable, NotFoundException } from '@nestjs/common';

import { ArticleRepository } from './article.repository';
import type {
  ArticleDto,
  ArticleListResult,
  CreateArticleDto,
  UpdateArticleDto,
} from './article.types';
import type { JwtPayload } from '../../common/strategies/jwt.strategy';

const ARTICLE_MANAGER_ROLES = new Set(['church_admin', 'system_admin']);

@Injectable()
export class ArticleService {
  constructor(private readonly articleRepository: ArticleRepository) {}

  findAll(
    filters: { category_id?: number; q?: string; status?: string },
    skip: number,
    take: number,
    user: JwtPayload | null,
  ): Promise<ArticleListResult> {
    const allowedStatuses = ARTICLE_MANAGER_ROLES.has(user?.role ?? '')
      ? filters.status ? [filters.status] : undefined
      : user
        ? filters.status
          ? ['published', 'internal'].includes(filters.status) ? [filters.status] : []
          : ['published', 'internal']
        : filters.status && filters.status !== 'published' ? [] : ['published'];

    return this.articleRepository.findAll(
      { ...filters, status: undefined, statuses: allowedStatuses },
      skip,
      take,
    );
  }

  async findBySlug(slug: string, user: JwtPayload | null = null): Promise<ArticleDto> {
    const article = await this.articleRepository.findBySlug(slug);

    const canView = article && (
      article.status === 'published' ||
      (article.status === 'internal' && Boolean(user)) ||
      ARTICLE_MANAGER_ROLES.has(user?.role ?? '')
    );

    if (!canView) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Article not found.' });
    }

    return article;
  }

  create(dto: CreateArticleDto, creatorId: string): Promise<ArticleDto> {
    return this.articleRepository.create(dto, creatorId);
  }

  async update(slug: string, dto: UpdateArticleDto): Promise<ArticleDto> {
    const article = await this.articleRepository.update(slug, dto);

    if (!article) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Article not found.' });
    }

    return article;
  }

  async delete(slug: string): Promise<void> {
    const article = await this.articleRepository.findBySlug(slug);
    if (!article) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Article not found.' });
    }
    await this.articleRepository.delete(slug);
  }

  findCategories(): Promise<{ id: number; name_vi: string; name_en: string; description_vi: string | null; description_en: string | null }[]> {
    return this.articleRepository.findCategories();
  }
}
