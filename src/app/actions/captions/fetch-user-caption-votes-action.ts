"use server";

import { createClient } from "@/utils/supabase/server";

// 100 UUIDs is about 3.7 KB of URL, well under the ~16 KB header limit.
const CHUNK_SIZE = 100;

/**
 * Fetch the user's votes for multiple captions
 * @returns Map of captionId to latest vote_value (1, -1, or null for no vote)
 */
export const fetchUserCaptionVotesAction = async (
  captionIds: string[]
): Promise<Record<string, 1 | -1 | null>> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || captionIds.length === 0) {
    return {};
  }

  const votesMap: Record<string, 1 | -1 | null> = {};
  captionIds.forEach((id) => {
    votesMap[id] = null;
  });

  const chunks: string[][] = [];
  for (let start = 0; start < captionIds.length; start += CHUNK_SIZE) {
    chunks.push(captionIds.slice(start, start + CHUNK_SIZE));
  }

  // Run the chunks in parallel instead of one after another.
  const results = await Promise.all(
    chunks.map((ids) =>
      supabase
        .from("caption_votes")
        .select("caption_id, vote_value, created_datetime_utc")
        .eq("profile_id", user.id)
        .in("caption_id", ids)
        .order("created_datetime_utc", { ascending: false })
    )
  );

  for (const { data, error } of results) {
    if (error) {
      console.error("Error fetching user votes:", error);
      return {};
    }

    data?.forEach((vote) => {
      if (!vote.caption_id || votesMap[vote.caption_id] !== null) {
        return;
      }
      const voteValue = Number(vote.vote_value);
      if (voteValue === 1 || voteValue === -1) {
        votesMap[vote.caption_id] = voteValue as 1 | -1;
      }
    });
  }

  return votesMap;
};