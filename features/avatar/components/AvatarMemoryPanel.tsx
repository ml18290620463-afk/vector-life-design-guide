import React from 'react';
import { reviewArchiveCognition } from '../../../services/avatarOntologyArchive';
import { AvatarMemoryDetail } from './AvatarMemoryDetail';
import type { useAvatarChatState } from './useAvatarChatState';
import type { useAvatarChatActions } from './useAvatarChatActions';

export function AvatarMemoryPanel({
  model,
  chatActions,
}: {
  model: ReturnType<typeof useAvatarChatState>;
  chatActions: ReturnType<typeof useAvatarChatActions>;
}) {
  const {
    understanding,
    pastEntries,
    setUnderstanding,
    liveGraph,
    refreshAvatarKnowledge,
    showToast,
  } = model;
  const { memoryCapture, reviseMemory } = chatActions;
  return (
    <>
      {memoryCapture.dialog}
      {understanding &&
        liveGraph.objects.some(
          (item) =>
            item.id === understanding.id && item.privacy.aiVisible && item.status === 'confirmed',
        ) && (
          <AvatarMemoryDetail
            key={understanding.id}
            memory={understanding}
            entries={pastEntries}
            onClose={() => setUnderstanding(null)}
            onSave={(_statement, status) => {
              if (status !== 'rejected') return;
              void reviewArchiveCognition(liveGraph, understanding, status, false)
                .then(() => {
                  setUnderstanding(null);
                  refreshAvatarKnowledge();
                })
                .catch((error) => showToast(error.message));
            }}
            onSupersede={(statement) => {
              void reviseMemory(understanding, statement)
                .then(() => setUnderstanding(null))
                .catch((error) => showToast(error.message));
            }}
          />
        )}
    </>
  );
}
