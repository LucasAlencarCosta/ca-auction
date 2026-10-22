import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, useToast, type ButtonProps } from '@/shared/ui';

export interface CopyLinkButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** Same-site path to copy as an absolute link, e.g. `/receipts/ABC123`. */
  path: string;
}

/** Copies the absolute link of `path` to the clipboard (receipt sharing, BR-SETTLE-06). */
export function CopyLinkButton({ path, variant = 'outline', size = 'sm', ...rest }: CopyLinkButtonProps) {
  const { t } = useTranslation('auctions');
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
    } catch {
      toast.error(t('room.copyFailed'));
    }
  }

  return (
    <Button variant={variant} size={size} onClick={copy} {...rest}>
      {copied ? t('common:buttons.copied') : t('room.copyLink')}
    </Button>
  );
}
