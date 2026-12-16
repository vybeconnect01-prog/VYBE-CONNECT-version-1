import React, { useState } from 'react';
import { Gift, MessageCircle, Send, Sparkles } from 'lucide-react';
import { TRENDING_HASHTAGS } from '../data/seedData';
import { INITIAL_GIFT_CATALOGUE } from '../data/giftCatalogue';
import { FeedMode, GiftTier, VybePost } from '../types/vybe';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

interface DesktopCompanionPanelProps {
  feedMode: FeedMode;
  liveHostHandle: string;
  activePost: VybePost | undefined;
  coins: number;
  giftsVisible?: boolean;
  giftCatalog?: GiftTier[];
  onAddComment: (postId: string, text: string) => void;
  onSendGiftDirect: (recipientHandle: string, giftId: string, isLive: boolean) => void;
  onOpenTopUp: () => void;
  onHashtagClick: (tag: string) => void;
}

export function DesktopCompanionPanel({
  feedMode,
  liveHostHandle,
  activePost,
  coins = 0,
  giftsVisible = false,
  giftCatalog = INITIAL_GIFT_CATALOGUE,
  onAddComment,
  onSendGiftDirect,
  onOpenTopUp,
  onHashtagClick,
}: DesktopCompanionPanelProps) {
  const [commentText, setCommentText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || !activePost) return;
    onAddComment(activePost.id, trimmed);
    setCommentText('');
  };

  const recipient = feedMode === 'live' ? liveHostHandle : activePost?.handle ?? '@zuri_decks';
  const featuredGifts = giftCatalog.filter((g) => g.active).slice(0, 6);

  return (
    <aside className="hidden xl:flex flex-col w-80 shrink-0 border-l border-white/8 bg-[#10101B] p-3.5 gap-3.5 overflow-y-auto no-scrollbar">
      {/* Quick Virtual Gifting Section */}
      {giftsVisible && (
        <div className="pb-3 border-b border-white/8">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-vybeCyan" />
              <h3 className="font-display font-bold text-xs text-white">Vybe Gifts</h3>
            </div>
            <button
              type="button"
              onClick={onOpenTopUp}
              className="text-[11px] font-bold text-vybeCyan hover:underline font-mono tabular-nums cursor-pointer"
            >
              {Number(coins ?? 0).toLocaleString()} VC +
            </button>
          </div>

          <p className="text-[11px] text-zinc-400 mb-2">
            Support <span className="text-vybeCyan font-semibold">{recipient}</span>
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            {featuredGifts.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onSendGiftDirect(recipient, g.id, feedMode === 'live')}
                className="flex items-center justify-between px-2.5 py-1.5 min-h-[34px] rounded-lg bg-white/[0.04] hover:bg-white/[0.09] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-base">{g.emoji}</span>
                  <span className="text-[11px] font-semibold text-white truncate">{g.name}</span>
                </div>
                <span className="text-[10px] font-bold text-vybeCyan font-mono tabular-nums shrink-0 ml-1">
                  {g.costVc.toLocaleString()}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Vybe Comments */}
      {feedMode !== 'live' && activePost && (
        <div className="flex-1 min-h-[220px] pb-3 border-b border-white/8 flex flex-col">
          <div className="flex items-center justify-between pb-2 border-b border-white/8">
            <div className="flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-vybeCyan" />
              <h3 className="font-display font-bold text-xs text-white">
                Comments ({activePost.comments.length})
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 max-w-[130px] min-w-0">
              <span className="truncate">{activePost.handle}</span>
              {activePost.verified && (
                <VerifiedBadge
                  size="xs"
                  isOfficial={isOfficialVybeAccount({ uid: activePost.authorUid })}
                />
              )}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar py-2.5 space-y-2.5">
            {activePost.comments.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6">
                Be the first to drop a comment on this Vybe.
              </p>
            ) : (
              activePost.comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2">
                  <div className="w-6 h-6 rounded-full bg-white/[0.06] flex items-center justify-center text-[10px] font-bold text-vybeCyan shrink-0">
                    {c.user.replace('@', '').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-[11px] font-bold text-zinc-300 truncate">
                        {c.user}
                      </span>
                      {(c.verified || isOfficialVybeAccount({ uid: c.uid })) && (
                        <VerifiedBadge
                          size="xs"
                          isOfficial={Boolean(
                            c.isOfficialAccount || isOfficialVybeAccount({ uid: c.uid })
                          )}
                        />
                      )}
                      <span className="text-[10px] text-zinc-500 shrink-0">{c.time}</span>
                    </div>
                    <p className="text-xs text-white mt-0.5 leading-snug">{c.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="pt-2 border-t border-white/8 flex items-center gap-1.5"
          >
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a comment..."
              className="flex-1 bg-white/[0.04] border border-white/10 rounded-full px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
            />
            <button
              type="submit"
              aria-label="Post comment"
              className="min-h-[32px] px-2.5 rounded-full bg-vybePurple text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer hover:brightness-110 transition"
            >
              <Send className="w-3 h-3" />
            </button>
          </form>
        </div>
      )}

      {/* Trending Hashtags Quick Jump */}
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <Sparkles className="w-3.5 h-3.5 text-vybeCyan" />
          <h3 className="font-display font-bold text-xs text-white">Trending Hashtags</h3>
        </div>
        <div className="space-y-1.5">
          {TRENDING_HASHTAGS.slice(0, 4).map((t) => (
            <button
              key={t.tag}
              type="button"
              onClick={() => onHashtagClick(t.tag)}
              className="w-full flex items-center justify-between text-left py-0.5 hover:text-vybeCyan transition cursor-pointer group"
            >
              <span className="text-xs font-semibold text-zinc-200 group-hover:text-vybeCyan truncate">
                {t.tag}
              </span>
              <span className="text-[10px] text-zinc-500 font-mono tabular-nums shrink-0 ml-2">
                {t.views.replace(' views', '')}
              </span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
