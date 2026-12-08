import { useEffect, useState } from 'react';

// 画面は URL の # で切り替える。どこに置いても動くように、# のあとは英数字とハイフンだけにする。
// 例：#assets、#approvals-R-101（以前の #/approvals/R-101 の形も読める）
const SECTIONS = ['collateral', 'assets', 'portfolio', 'cashflow', 'approvals', 'data'] as const;

export function parseHash(hash: string): string[] {
  const h = decodeURIComponent(hash.replace(/^#\/?/, ''));
  if (!h || h === 'home') return [];
  if (h.includes('/')) return h.split('/').filter(Boolean);
  for (const s of SECTIONS) {
    if (h === s) return [s];
    if (h.startsWith(`${s}-`)) return [s, h.slice(s.length + 1)];
  }
  return [h];
}

export function useRoute(): string[] {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parseHash(hash);
}

export const href = (...parts: string[]) => (parts.length ? `#${parts.map(encodeURIComponent).join('-')}` : '#home');
