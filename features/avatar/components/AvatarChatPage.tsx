import '../../../styles/lazy/avatar.css';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';








import React, { useEffect, useState } from 'react';


import './avatarGuidance.css';






import {
  initializeAvatarOntology,
  settleExpiredAvatarOntology,
  type AvatarOntologySnapshot,
} from '../../../services/avatarOntologyStore';


import type { AvatarChatPageProps } from './avatarChatPageTypes';
import { AvatarChatRuntime } from './AvatarChatRuntime';
export const AvatarChatPage: React.FC<AvatarChatPageProps> = (props) => {
  const { t } = useAvatarLanguage();
  const [graph, setGraph] = useState<AvatarOntologySnapshot | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void initializeAvatarOntology()
      .then(() => settleExpiredAvatarOntology())
      .then(
        (value) => {
          if (active) setGraph(value);
        },
        (reason: unknown) => {
          if (active)
            setError(
              reason instanceof Error
                ? reason.message
                : t('分身资料读取失败', 'Could not read avatar data.'),
            );
        },
      );
    return () => {
      active = false;
    };
  }, [t]);
  if (error) return <div role="alert">{error}</div>;
  if (!graph) return <div role="status">{t('正在核验分身资料…', 'Verifying avatar data…')}</div>;
  return <AvatarChatRuntime {...props} initialGraph={graph} />;
};
