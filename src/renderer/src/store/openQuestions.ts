/**
 * Which agents have a multiple choice question open (0.5.3 bug 19). Module
 * level because the hook stream that feeds it and the drains that read it live
 * in different effects of useHive, which is mounted once. Its own small module
 * so a screen can read it without loading useHive (O62).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { OpenQuestionTracker } from '../../../shared/openQuestion';
import { terminalScreenLines } from '@/components/terminalPool';
import { promptOnScreen } from '@shared/providerAutomation';

export const openQuestions = new OpenQuestionTracker();

/** Has this agent a question open for the person? What a held queue waits on first (O62). */
export function useQuestionOpen(agentId: string | undefined, ptyId?: string): boolean {
  const hooked = useSyncExternalStore((fn) => openQuestions.subscribe(fn), () => openQuestions.isOpen(agentId), () => false);
  const [observed, setObserved] = useState<{ ptyId: string; open: boolean } | null>(null);
  useEffect(() => {
    if (!ptyId) return;
    let live = true, reading = false;
    const read = async () => {
      if (reading) return;
      reading = true;
      try {
        const ptys = await window.cth.listPtys();
        if (!live) return;
        const lines = terminalScreenLines(ptyId);
        setObserved({ ptyId, open: !!ptys.find(p => p.id === ptyId)?.questionOpen || !!lines && promptOnScreen(lines) });
      } catch { /* A failed observation cannot mean the question was answered. */ }
      finally { reading = false; }
    };
    void read();
    const timer = setInterval(() => { void read(); }, 2000);
    return () => { live = false; clearInterval(timer); };
  }, [agentId, ptyId]);
  return !!ptyId && (hooked || observed?.ptyId === ptyId && observed.open);
}
