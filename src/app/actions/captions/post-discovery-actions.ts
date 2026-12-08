'use server'

import { createClient } from '@/utils/supabase/server'

const pageSize = 50

export async function fetchCaptionCommentsAction(captionId: string, offset = 0) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('fetch_caption_comments', {
    target_caption_id: captionId,
    page_size: pageSize,
    page_offset: Math.max(0, offset),
  })
  if (error) throw new Error('Could not load comments for this post.')
  return data ?? []
}

export async function addCaptionCommentAction(captionId: string, content: string) {
  const normalized = content.trim()
  if (!normalized || normalized.length > 2000) {
    throw new Error(
      'Comments must be between 1 and 2000 characters.'
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user || user.is_anonymous || user.app_metadata?.provider === 'anonymous') {
    throw new Error('Sign in to comment on posts.')
  }

  const { data: inserted, error } = await supabase
    .from('caption_comments')
    .insert({ caption_id: captionId, profile_id: user.id, content: normalized })
    .select('id, created_datetime_utc')
    .single()
  if (error) throw new Error('Could not post your comment. Please try again.')

  const { data: profile } = await supabase
    .from('profiles')
    .select('first_name, last_name')
    .eq('id', user.id)
    .maybeSingle()
  return {
    id: inserted.id,
    caption_id: captionId,
    profile_id: user.id,
    content: normalized,
    created_datetime_utc: inserted.created_datetime_utc,
    first_name: profile?.first_name ?? null,
    last_name: profile?.last_name ?? null,
  }
}

export async function deleteCaptionCommentAction(commentId: string) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user || user.is_anonymous || user.app_metadata?.provider === 'anonymous') {
    throw new Error('Sign in to delete comments.')
  }
  const { data, error } = await supabase
    .from('caption_comments')
    .delete()
    .eq('id', commentId)
    .eq('profile_id', user.id)
    .select('id')
  if (error) throw new Error('Could not delete this comment.')
  if (!data?.length) throw new Error('You can only delete your own comments.')
  return { success: true }
}

export async function fetchMoreLikeThisAction(captionId: string, offset = 0) {
  const supabase = await createClient()
  const { data: source, error: sourceError } = await supabase
    .from('captions')
    .select('id, category, image_id')
    .eq('id', captionId)
    .eq('is_public', true)
    .maybeSingle()
  if (sourceError || !source) throw new Error('This post is no longer available.')
  const { data: sourceImage, error: sourceImageError } = await supabase
    .from('images')
    .select('id')
    .eq('id', source.image_id)
    .eq('is_public', true)
    .maybeSingle()
  if (sourceImageError || !sourceImage) throw new Error('This post is no longer available.')
  if (!source.category) return { category: null, posts: [], nextOffset: null }

  const { data, error } = await supabase
    .from('captions')
    .select('id, content, image_id, category, like_count, created_datetime_utc')
    .eq('category', source.category)
    .eq('is_public', true)
    .neq('id', captionId)
    .order('like_count', { ascending: false })
    .order('created_datetime_utc', { ascending: false })
    .range(Math.max(0, offset), Math.max(0, offset) + 99)
  if (error) throw new Error('Could not load related posts.')

  const imageIds = [...new Set((data ?? []).map((row) => row.image_id))]
  const { data: images, error: imagesError } = imageIds.length
    ? await supabase.from('images').select('id, url').in('id', imageIds).eq('is_public', true)
    : { data: [], error: null }
  if (imagesError) throw new Error('Could not load related post images.')
  const imageById = new Map((images ?? []).map((image) => [image.id, image.url]))

  const now = Date.now()
  const posts = (data ?? [])
    .map((row) => {
      const ageInDays = Math.max(
        0,
        (now - new Date(row.created_datetime_utc).getTime()) / 86_400_000
      )
      const recency = Math.exp(-ageInDays / 45)
      const popularity = Math.log1p(Math.max(0, row.like_count ?? 0))
      return {
        id: row.id,
        content: row.content ?? '',
        imageUrl: imageById.get(row.image_id) ?? '',
        category: row.category,
        score: popularity + recency,
      }
    })
    .filter((post) => post.imageUrl)
    .sort((a, b) => b.score - a.score)
    .slice(0, 24)

  return {
    category: source.category,
    posts,
    nextOffset: data?.length === 100 ? Math.max(0, offset) + 100 : null,
  }
}
