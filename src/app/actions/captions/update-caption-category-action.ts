'use server'

import { createClient } from '@/utils/supabase/server'

const memeCategories = [
  'College & University', 'Relationships', 'Work & Career', 'Pop Culture',
  'Everyday Life', 'Sarcasm', 'Dark Humor', 'Food', 'Travel',
]

export async function updateCaptionCategoryAction(captionIds: string[], category: string) {
  if ((category !== '' && !memeCategories.includes(category)) || captionIds.length === 0) return
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Sign in to assign a category.')
  const { data, error } = await supabase.from('captions').update({ category: category || null })
    .in('id', captionIds).eq('profile_id', user.id).select('id')
  if (error) throw new Error('Could not assign the meme category.')
  if (!data?.length) throw new Error('You can only update categories on your own captions.')
}
