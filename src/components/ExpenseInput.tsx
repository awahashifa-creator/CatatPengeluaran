import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Calendar,
  Mic,
  MicOff,
  RotateCcw,
  Lightbulb,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { getTodayDateString } from '../utils/formatters';

interface ExpenseInputProps {
  onExtract: (text: string, date: string) => Promise<boolean>;
  isLoading: boolean;
  statusMessage?: { type: 'success' | 'error'; message: string } | null;
  theme?: 'dark' | 'light';
}

const PRESET_EXAMPLES = [
  'Tadi beli kopi 25rb, bensin 50rb, dan makan siang 30rb',
  'Beli martabak 40k, token listrik 100rb, sama parkir 3rb',
  'Belanja mingguan di supermarket 250rb, obat batuk 35.000, paket data 60rb',
  'Nonton bioskop 50rb, popcorn 35k, dan grab pulang 20rb',
];

export const ExpenseInput: React.FC<ExpenseInputProps> = ({
  onExtract,
  isLoading,
  statusMessage,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [text, setText] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayDateString());
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<any>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      setSpeechSupported(true);
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'id-ID';

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setText((prev) => (prev ? `${prev}, ${transcript}` : transcript));
        setIsRecording(false);
      };

      recognition.onerror = () => {
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleSpeechRecognition = () => {
    if (!recognitionRef.current) return;
    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (err) {
        console.error('Speech recognition error:', err);
      }
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!text.trim() || isLoading) return;

    const success = await onExtract(text, selectedDate);
    if (success) {
      setText('');
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleApplyPreset = (preset: string) => {
    setText(preset);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  return (
    <div
      className={`h-full border rounded-xl p-5 sm:p-6 flex flex-col justify-between transition-colors duration-300 ${
        isDark
          ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
          : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
      }`}
    >
      <form onSubmit={handleSubmit} className="h-full flex flex-col justify-between gap-4">
        <div className="space-y-4">
          {/* Header Title & Date Picker */}
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold shrink-0 border transition-colors duration-300 ${
                    isDark
                      ? 'bg-[#182E25] text-[#34D399] border-[#234034]'
                      : 'bg-[#FAF8FD] text-[#7C3AED] border-[#DFD7EB]'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    className={`text-sm sm:text-base font-bold tracking-tight ${
                      isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                    }`}
                  >
                    Input Kalimat Pengeluaran
                  </h2>
                  <p
                    className={`text-xs font-medium leading-snug ${
                      isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
                    }`}
                  >
                    Ketik santai sehari-hari, otomatis diekstrak ke tabel
                  </p>
                </div>
              </div>
            </div>

            {/* Date Selector */}
            <div
              className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 border transition-colors duration-300 ${
                isDark
                  ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                  : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <label
                  htmlFor="expense-date-input"
                  className={`text-xs font-semibold ${
                    isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
                  }`}
                >
                  Tanggal Transaksi
                </label>
              </div>
              <input
                id="expense-date-input"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                onClick={(e) => {
                  try {
                    (e.currentTarget as any).showPicker?.();
                  } catch {}
                }}
                style={{ colorScheme: isDark ? 'dark' : 'light' }}
                className={`bg-transparent text-xs font-bold font-mono tabular-nums focus:outline-none cursor-pointer border-none ${
                  isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              />
            </div>
          </div>

          {/* Text Area */}
          <div className="relative">
            <textarea
              ref={textareaRef}
              id="expense-textarea-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={4}
              placeholder="Ketik catatan pengeluaran Anda di sini..."
              className={`w-full min-h-[116px] border rounded-lg px-3.5 py-3 text-sm leading-relaxed transition-colors duration-200 resize-none font-normal focus:outline-none ${
                isDark
                  ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                  : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder-[#635A73]/65 focus:bg-white focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
              }`}
            />

            {/* Voice Input Button */}
            {speechSupported && (
              <button
                type="button"
                id="btn-voice-dictation"
                onClick={toggleSpeechRecognition}
                className={`absolute right-2.5 bottom-2.5 p-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isRecording
                    ? 'bg-rose-500 text-white'
                    : isDark
                    ? 'bg-[#182E25] hover:bg-[#234034] text-[#ECFDF5] border border-[#234034]'
                    : 'bg-white hover:bg-[#F5F2FA] text-[#1E1926] border border-[#DFD7EB]'
                }`}
                title={isRecording ? 'Berhenti mendengarkan' : 'Dikte suara (bahasa Indonesia)'}
              >
                {isRecording ? (
                  <MicOff className="w-4 h-4 text-white" />
                ) : (
                  <Mic className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                )}
              </button>
            )}
          </div>

          {/* Preset Examples */}
          <div className="space-y-2">
            <div
              className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Template cepat (klik untuk mengisi):</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {PRESET_EXAMPLES.map((example, idx) => (
                <button
                  key={idx}
                  type="button"
                  id={`btn-preset-example-${idx}`}
                  onClick={() => handleApplyPreset(example)}
                  className={`text-[11px] px-2.5 py-1.5 rounded-md border transition-colors duration-200 text-left cursor-pointer font-medium truncate ${
                    isDark
                      ? 'bg-[#182E25]/60 hover:bg-[#182E25] text-[#ECFDF5] border-[#234034] hover:border-[#34D399]/50'
                      : 'bg-[#FAF8FD] hover:bg-[#F5F2FA] text-[#1E1926] border-[#DFD7EB] hover:border-[#8B5CF6]/60'
                  }`}
                  title={example}
                >
                  &ldquo;{example}&rdquo;
                </button>
              ))}
            </div>
          </div>

          {/* Status Message Feedback */}
          {statusMessage && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 transition-colors ${
                statusMessage.type === 'success'
                  ? isDark
                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : isDark
                  ? 'bg-rose-950/50 border-rose-700/60 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
              )}
              <div className="flex-1 font-medium leading-snug">{statusMessage.message}</div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className={`flex items-center justify-between pt-3 border-t flex-wrap gap-2.5 ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
          <div className={`flex items-center gap-1.5 text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
            <kbd
              className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                isDark
                  ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                  : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] font-semibold'
              }`}
            >
              Ctrl + Enter
            </kbd>
            <span className="hidden sm:inline">simpan cepat</span>
          </div>

          <div className="flex items-center gap-2 ml-auto w-full sm:w-auto">
            {text.trim().length > 0 && (
              <button
                type="button"
                id="btn-clear-textarea"
                onClick={() => setText('')}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-[#234034] text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                    : 'border-[#DFD7EB] text-[#635A73] hover:text-[#1E1926] hover:bg-[#FAF8FD]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                Reset
              </button>
            )}

            <button
              type="submit"
              id="btn-submit-expense"
              disabled={isLoading || !text.trim()}
              className={`min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg font-bold text-xs sm:text-sm transition-colors duration-200 active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isDark
                  ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                  : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
              }`}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengekstrak...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Ekstrak &amp; Simpan</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
