'use client';

import { useState, useRef, useEffect } from 'react';
import {
  SparklesDuotone, GitBranchDuotone, Trash2Duotone,
} from '@/components/ui/rune-icons';
import { type ActivityItem } from './activity-feed';
import { chat as chatApi } from '@/lib/api';
import { CopyButton } from '@/components/motion/copy-button';
import { ReasoningText } from '@/components/agents/loading-states/reasoning-text';
import { PlaceholdersAndVanishInput } from '@/components/ui/placeholders-and-vanish-input';
import { useRepoSuggestions } from '@/app/dashboard/hooks/useRepoSuggestions';
import { MarkdownMessage } from './markdown-message';

type Message = {
  id: string;
  role: 'user' | 'bot';
  content: string;
  dependencies?: string[];
  target_entity?: string;
  timestamp: Date;
};

interface CopilotPanelProps {
  onActivity: (item: ActivityItem) => void;
  initialQuery?: string | null;
  onClearInitialQuery?: () => void;
  activeRepoId?: string;
  initialSimSymbol?: string | null;
  onClearInitialSimSymbol?: () => void;
  onInspectSymbol?: (symbol: string) => void;
}

export function CopilotPanel({
  onActivity,
  initialQuery,
  onClearInitialQuery,
  activeRepoId,
  initialSimSymbol,
  onClearInitialSimSymbol,
  onInspectSymbol,
}: CopilotPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'chat' | 'simulate'>('chat');
  const [simSymbol, setSimSymbol] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { prompts: dynamicPrompts, repository: activeRepoLabel } = useRepoSuggestions(activeRepoId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (initialQuery && !isTyping) {
      void handleSubmit(undefined, initialQuery);
      onClearInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  useEffect(() => {
    if (initialSimSymbol) {
      setMode('simulate');
      setSimSymbol(initialSimSymbol);
      setInput(`What breaks if I change the signature or return type of ${initialSimSymbol}?`);
      onClearInitialSimSymbol?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSimSymbol]);

  const handleSubmit = async (e?: React.FormEvent, prefill?: string) => {
    e?.preventDefault();
    const query = prefill ?? input;
    if (!query.trim() || isTyping) return;

    const userMsg: Message = { id: crypto.randomUUID(), role: 'user', content: query, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    onActivity({ id: userMsg.id, query, type: 'chat', time: 'just now' });

    try {
      const data = await chatApi(query, {
        ...(activeRepoId ? { repoId: activeRepoId } : {}),
        ...(mode === 'simulate' && simSymbol.trim()
          ? { mode: 'simulate', symbol: simSymbol.trim() }
          : {}),
      });
      const botMsg: Message = {
        id: crypto.randomUUID(),
        role: 'bot',
        content: data.answer,
        dependencies: data.dependencies,
        target_entity: data.target_entity,
        timestamp: new Date(),
      };
      if (data.target_entity) {
        onActivity({ id: botMsg.id, query, entity: data.target_entity, type: 'dependency', time: 'just now' });
      }
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const isNetworkError = err instanceof TypeError;
      setMessages((prev) => [...prev, {
        id: crypto.randomUUID(),
        role: 'bot',
        content: isNetworkError
          ? 'Could not reach the API server. Please check backend status.'
          : `Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        timestamp: new Date(),
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const formatTime = (d: Date) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex-1 flex flex-col overflow-hidden animate-fade-in">
      {/* Header */}
      <div className="px-4 sm:px-6 lg:px-7 py-4 border-b border-neutral-100 dark:border-neutral-800/60 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-neutral-950">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 flex items-center justify-center shrink-0">
            <SparklesDuotone className="w-4 h-4 text-orange-500 dark:text-orange-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 tracking-tight">Copilot Chat</h1>
            <p className="text-neutral-600 dark:text-neutral-300 text-xs truncate">Powered by GraphRAG · Ask anything about the codebase</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === 'chat'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              GraphRAG Chat
            </button>
            <button
              type="button"
              onClick={() => setMode('simulate')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === 'simulate'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              What-If Simulator
            </button>
          </div>
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300 hover:text-red-500 dark:hover:text-red-400 transition-colors text-xs border border-neutral-200 dark:border-neutral-700 hover:border-red-200 dark:hover:border-red-500/30 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900"
            >
              <Trash2Duotone className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {mode === 'simulate' && (
        <div className="px-4 sm:px-6 lg:px-7 py-2.5 border-b border-orange-500/20 bg-orange-500/5 flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
            <GitBranchDuotone className="w-3.5 h-3.5" />
            Target Symbol:
          </span>
          <input
            type="text"
            value={simSymbol}
            onChange={(e) => setSimSymbol(e.target.value)}
            placeholder="e.g. verifyGitHubSignature or analyzeBlastRadius"
            className="flex-1 min-w-[220px] max-w-sm h-7 px-2.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-orange-500"
          />
          <span className="text-[11px] text-neutral-600 dark:text-neutral-300">
            Runs 3-hop SQL blast radius first, then generates a migration checklist.
          </span>
        </div>
      )}

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto scrollbar-hide px-6 py-5 space-y-4 bg-neutral-50/50 dark:bg-neutral-950">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-6 text-center pb-20">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 flex items-center justify-center">
              <SparklesDuotone className="w-8 h-8 text-orange-400 dark:text-orange-400/60" />
            </div>
            <div>
              <p className="text-neutral-700 dark:text-neutral-200 text-base font-semibold">
                {activeRepoLabel ? `Explore ${activeRepoLabel}` : 'Start exploring your codebase'}
              </p>
              <p className="text-neutral-600 dark:text-neutral-300 text-sm mt-1">
                {dynamicPrompts.length > 0
                  ? 'AST-synthesized questions tailored to your active repository'
                  : 'Index a repository first, then ask anything about it'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 max-w-lg justify-center">
              {dynamicPrompts.map((p, i) => (
                <button
                  key={i}
                  onClick={() => handleSubmit(undefined, p.text)}
                  className="px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-full text-neutral-600 dark:text-neutral-300 hover:text-neutral-800 dark:hover:text-neutral-200 hover:border-orange-200 dark:hover:border-orange-500/30 hover:bg-orange-50 dark:hover:bg-orange-500/5 text-xs transition-all duration-200"
                >
                  {p.text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 animate-fade-in ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'bot' && (
                <div className="w-7 h-7 rounded-lg bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <SparklesDuotone className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
                </div>
              )}

              <div className={`min-w-0 max-w-2xl group ${msg.role === 'user' ? '' : 'flex-1'}`}>
                <div className={`flex items-center gap-2 mb-1 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                  <span className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium">
                    {msg.role === 'user' ? 'You' : 'CORTEX'}
                  </span>
                  <span className="text-[11px] text-neutral-600 dark:text-neutral-300">{formatTime(msg.timestamp)}</span>
                </div>

                <div
                  className={`relative rounded-2xl px-4 py-3 min-w-0 break-words overflow-x-auto ${
                    msg.role === 'user'
                      ? 'bg-orange-500 text-white border border-orange-400'
                      : 'bg-white dark:bg-neutral-900/80 border border-neutral-100 dark:border-neutral-800/60 text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <MarkdownMessage content={msg.content} />
                  )}

                  {/* Interactive Dependency Citations */}
                  {msg.dependencies && msg.dependencies.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-700/50">
                      <div className="flex items-center gap-1.5 mb-2">
                        <GitBranchDuotone className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
                        <p className="text-xs text-orange-600 dark:text-orange-400 font-semibold">
                          Related code for{' '}
                          <button
                            type="button"
                            onClick={() => msg.target_entity && onInspectSymbol?.(msg.target_entity)}
                            className="font-mono bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded hover:underline"
                          >
                            {msg.target_entity}
                          </button>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.dependencies.map((dep, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => onInspectSymbol?.(dep)}
                            title="Inspect in Dependency Explorer"
                            className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 font-mono bg-neutral-100 dark:bg-neutral-800 hover:bg-orange-500/10 hover:text-orange-600 dark:hover:text-orange-400 border border-neutral-200 dark:border-neutral-700 hover:border-orange-500/40 px-2 py-0.5 rounded-md text-[11px] transition-colors"
                          >
                            <span className="text-orange-500">→</span>
                            {dep}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.role === 'bot' && (
                    <div className="mt-2 flex justify-end opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <CopyButton
                        value={msg.content}
                        showLabel
                        className="h-6 px-2 text-[11px]"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}

        {/* Reasoning indicator */}
        {isTyping && (
          <div className="flex gap-3 items-start animate-fade-in">
            <div className="w-7 h-7 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
              <SparklesDuotone className="w-3.5 h-3.5 text-orange-500" />
            </div>
            <div className="bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-xl px-4 py-3">
              <ReasoningText
                variant="cascade"
                className="text-xs font-mono"
                phrases={[
                  'Parsing query intent',
                  'Searching Pinecone vectors',
                  'Traversing AST call graph',
                  'Synthesizing grounded answer',
                ]}
              />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-neutral-200 dark:border-neutral-800/80 shrink-0 bg-white dark:bg-neutral-950">
        <div className="max-w-3xl mx-auto">
          <PlaceholdersAndVanishInput
            placeholders={
              dynamicPrompts.length > 0
                ? dynamicPrompts.map((p) => p.text)
                : ['Ask anything about your indexed repository...']
            }
            onChange={(e) => setInput(e.target.value)}
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
          />
        </div>
        <p className="text-neutral-600 dark:text-neutral-300 text-[11px] mt-2 text-center font-mono">
          Hybrid GraphRAG · Pinecone + PostgreSQL AST
        </p>
      </div>
    </div>
  );
}
