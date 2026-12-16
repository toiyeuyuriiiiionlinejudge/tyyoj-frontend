/**
 * @file Self-hosted Emoji Picker popover (zero external CDNs, portaled above Glass cards).
 */

import React from 'react';
import { FloatingPopover } from './Portal';

const EMOJI_GROUPS: readonly { key: string; emojis: readonly string[] }[] = [
  {
    key: 'reactions',
    emojis: ['👍', '❤️', '😂', '😮', '🎉', '🚀', '🔥', '😢', '👀', '✅', '💯', '🧠'],
  },
  {
    key: 'expressions',
    emojis: ['😀', '😄', '😅', '😉', '😊', '🥳', '🤔', '😭', '😡', '🫡', '👏', '🙏'],
  },
  {
    key: 'symbols',
    emojis: ['💻', '⚡', '🏆', '🥇', '🎯', '📌', '🔒', '🛡️', '✨', '💡', '🐛', '🔧'],
  },
];

export interface EmojiPickerPopoverProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  align?: 'left' | 'right';
}

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({
  isOpen,
  anchorRef,
  onClose,
  onSelect,
  align = 'left',
}) => {
  return (
    <FloatingPopover
      isOpen={isOpen}
      anchorRef={anchorRef}
      onClose={onClose}
      align={align}
      dataMenuAttr="data-emoji-picker"
      className="w-64 rounded-2xl tyyoj-glass-modal p-2.5 z-[67]"
    >
      <div className="space-y-2">
        {EMOJI_GROUPS.map((group) => (
          <div key={group.key} className="grid grid-cols-6 gap-1">
            {group.emojis.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onSelect(emoji);
                  onClose();
                }}
                className="h-8 rounded-lg flex items-center justify-center text-base hover:bg-pink-500/15 dark:hover:bg-pink-400/20 transition cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        ))}
      </div>
    </FloatingPopover>
  );
};
