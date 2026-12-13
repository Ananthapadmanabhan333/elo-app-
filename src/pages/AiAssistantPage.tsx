import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  Send,
  Mic,
  FileText,
  Cpu,
  BarChart2,
  ClipboardList,
  AlertTriangle,
  RotateCcw,
  ArrowRight,
  HeartHandshake,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { Button, Card } from '@/components/ui/Primitives';

const QUICK_QUESTIONS = [
  {
    label: "Summarise today's activity",
    prompt: 'What happened today?',
    icon: FileText,
  },
  {
    label: 'Which devices are offline?',
    prompt: 'Which devices are offline and what is the current sensor health?',
    icon: Cpu,
  },
  {
    label: "Show this week's activity",
    prompt: "Show this week's activity and mobility trends.",
    icon: BarChart2,
  },
  {
    label: 'Generate weekly report',
    prompt: 'Generate weekly report for all household residents.',
    icon: ClipboardList,
  },
  {
    label: 'Explain latest fall event',
    prompt: 'Explain the latest fall event and suggested caregiver actions.',
    icon: AlertTriangle,
  },
  {
    label: 'Identify prolonged inactivity',
    prompt: 'Identify any prolonged inactivity or stationary windows today.',
    icon: BarChart2,
  },
];

export function AiAssistantPage() {
  const navigate = useNavigate();
  const { chatMessages, fallEvents, devices, sendAiPrompt, clearChatHistory, addToast } =
    useEpoStore();
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);

  const latestFall = fallEvents[0];
  const deviceNeedingUpdate = devices.find(
    (d) => d.firmwareVersion !== d.latestFirmwareVersion
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    sendAiPrompt(input.trim());
    setInput('');
  };

  const handleVoiceSimulate = () => {
    setListening(true);
    setTimeout(() => {
      setListening(false);
      const voiceQuery = 'What happened today?';
      sendAiPrompt(voiceQuery);
      addToast({
        title: 'Voice Query Transcribed',
        description: `"${voiceQuery}"`,
        variant: 'success',
      });
    }, 900);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">AI Assistant</h1>
          <p className="text-sm text-slate-500 mt-0.5">Your intelligent care companion</p>
        </div>

        <Button variant="outline" size="sm" onClick={clearChatHistory}>
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Conversation
        </Button>
      </div>

      {/* Main Chat & Quick Questions Layout (Matches Bottom-Left Reference Image!) */}
      <Card className="p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Chat Stream + Input (8 cols) */}
          <div className="lg:col-span-8 flex flex-col justify-between min-h-[500px]">
            <div className="space-y-5 max-h-[440px] overflow-y-auto pr-2">
              {chatMessages.length === 0 ? (
                <div className="py-16 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-[#0E7C55] flex items-center justify-center mx-auto mb-3">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    EPO AI Assistant Ready
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Ask a question below or pick a quick question to inspect live resident telemetry,
                    sensor health, or recorded fall events.
                  </p>
                </div>
              ) : (
                chatMessages.map((msg) => {
                if (msg.sender === 'user') {
                  return (
                    <div key={msg.id} className="flex flex-col items-end">
                      <div className="px-4 py-2.5 rounded-2xl rounded-tr-xs bg-[#0E7C55] text-white text-sm font-medium shadow-xs max-w-md">
                        {msg.text}
                      </div>
                      <span className="text-[11px] text-slate-400 mt-1 mr-1">
                        {msg.timestamp}
                      </span>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#0E7C55] text-white flex items-center justify-center shrink-0 shadow-xs mt-1">
                      <ShieldCheck className="w-5 h-5" />
                    </div>

                    <div className="flex-1 max-w-xl">
                      <div className="p-4 sm:p-5 rounded-2xl rounded-tl-xs bg-slate-50/90 border border-slate-200/80 space-y-3">
                        <p className="text-sm font-bold text-slate-900">{msg.text}</p>

                        {msg.bullets && (
                          <ul className="space-y-2.5">
                            {msg.bullets.map((b, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700"
                              >
                                <CheckCircle2 className="w-4 h-4 text-[#0E7C55] shrink-0 mt-0.5" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/70">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                              Authorised Household Source References
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.citations.map((cit, cIdx) => (
                                <span
                                  key={cIdx}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-600"
                                >
                                  <span className="text-[#0E7C55] font-bold">
                                    [{cit.source_type}: {cit.source_id}]
                                  </span>{' '}
                                  {cit.label}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.disclaimer && (
                          <p className="text-[10px] text-slate-500 bg-amber-50/70 border border-amber-200/70 rounded-lg px-2.5 py-1.5">
                            {msg.disclaimer}
                          </p>
                        )}

                        {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/70 flex flex-wrap gap-2">
                            {msg.suggestedActions.map((act, idx) => (
                              <button
                                key={idx}
                                onClick={() => {
                                  if (act.route) navigate(act.route);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-xs font-semibold text-[#0E7C55] border border-emerald-200 transition-colors cursor-pointer"
                              >
                                {act.label}
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="text-right">
                          <span className="text-[11px] text-slate-400">{msg.timestamp}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }))}
            </div>

            {/* Bottom Prompt Input Bar */}
            <form onSubmit={handleSend} className="mt-6 flex items-center gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about activities, events, devices..."
                  className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0E7C55] shadow-2xs"
                />
                <button
                  type="button"
                  onClick={handleVoiceSimulate}
                  title="Voice query input"
                  className={`absolute right-3 top-2.5 p-1.5 rounded-lg transition-colors cursor-pointer ${
                    listening
                      ? 'bg-red-100 text-red-600 animate-pulse'
                      : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
              </div>

              <button
                type="submit"
                className="w-11 h-11 rounded-xl bg-[#0E7C55] hover:bg-[#0B6444] text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Right: Quick Questions & Caregiver Actions Panel (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Quick Questions</h2>
              <div className="space-y-2">
                {QUICK_QUESTIONS.map((q) => {
                  const Icon = q.icon;
                  return (
                    <button
                      key={q.label}
                      onClick={() => sendAiPrompt(q.prompt)}
                      className="w-full flex items-center gap-2.5 p-3 rounded-xl bg-white hover:bg-emerald-50/60 border border-slate-200/90 hover:border-emerald-300 text-left text-xs font-semibold text-slate-700 transition-all cursor-pointer"
                    >
                      <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{q.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Suggested Caregiver Actions Box */}
            <div className="p-4 rounded-2xl bg-[#EBF8F2] border border-emerald-200/80 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0E7C55] flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4" /> AI Recommended Care Actions
              </h3>
              {!latestFall && !deviceNeedingUpdate ? (
                <p className="text-xs text-slate-600 leading-relaxed">
                  No pending action items. Recommendations will appear here automatically as radar
                  sensors report events or firmware updates become available.
                </p>
              ) : (
                <>
                  {latestFall && (
                    <p className="text-xs text-slate-700 leading-relaxed">
                      • Review {latestFall.id} in {latestFall.room} ({latestFall.residentName},{' '}
                      {latestFall.status}).
                    </p>
                  )}
                  {deviceNeedingUpdate && (
                    <p className="text-xs text-slate-700 leading-relaxed">
                      • Install Firmware {deviceNeedingUpdate.latestFirmwareVersion} on{' '}
                      {deviceNeedingUpdate.name} ({deviceNeedingUpdate.room}).
                    </p>
                  )}
                </>
              )}
              <div className="pt-1">
                <Button
                  variant="emerald"
                  size="sm"
                  onClick={() => navigate('/devices')}
                  className="w-full"
                >
                  Open Sensor Diagnostics
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
