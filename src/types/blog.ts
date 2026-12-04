/**
 * @file Shared TypeScript contracts for the Blog & Editorial subsystem.
 */

export interface BlogAuthorChip {
  id: number;
  username: string;
  avatar_url: string;
}

export interface BlogOrganizationRef {
  id: number;
  slug: string;
  name: string;
}

export interface BlogTagItem {
  id: number;
  slug: string;
  name: string;
  name_vi?: string;
  description?: string;
  post_count?: number;
}

export interface BlogTranslationFields {
  title: string;
  summary: string;
  content: string;
  [key: string]: string;
}

export interface BlogCommentItem {
  id: number;
  user_id: number;
  parent_id: number | null;
  author: string;
  author_avatar: string;
  body: string;
  score: number;
  is_locked: boolean;
  created_at: string;
  updated_at: string;
  can_delete: boolean;
}

export interface BlogPostItem {
  id: number;
  slug: string;
  title: string;
  summary: string;
  content: string;
  base_title?: string;
  base_summary?: string;
  base_content?: string;
  author: string;
  author_avatar?: string;
  authors: BlogAuthorChip[];
  organization_id: number | null;
  organization: BlogOrganizationRef | null;
  is_public: boolean;
  is_global: boolean;
  is_sticky: boolean;
  is_pinned: boolean;
  publish_after: string;
  og_image: string;
  created_at: string;
  updated_at: string;
  tags: BlogTagItem[];
  comment_count: number;
  can_edit: boolean;
  can_delete: boolean;
  translations?: Record<string, BlogTranslationFields>;
  comments?: BlogCommentItem[];
}

export interface BlogPaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  has_next: boolean;
}

export interface BlogMetaCapabilities {
  can_create: boolean;
  can_set_global: boolean;
  can_set_sticky: boolean;
  admin_organizations: BlogOrganizationRef[];
  tags: BlogTagItem[];
}
