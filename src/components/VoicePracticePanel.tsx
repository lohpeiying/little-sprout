import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Volume2, CheckCircle2 } from 'lucide-react';
import { GameLanguage, WordEntry, VoiceRecordingItem } from '../types';
import { playSuccessChime, speakText, speakTeacher } from '../utils/audio';
import { mediaDb } from '../utils/mediaDb';

interface VoicePracticePanelProps {
  childId: string;
  word: WordEntry;
  lang?: GameLanguage;
  onVoiceSuccess: (points: number) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoicePracticePanel: React.FC<VoicePracticePanelProps> = ({
  childId,
  word,
  lang = 'en',
  onVoiceSuccess,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [savedClipUrl, setSavedClipUrl] = useState<string | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const animIdRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const isZh = lang === 'zh';

  useEffect(() => {
    setTranscript('');
    setFeedback('');
    setErrorMsg('');
  }, [word.id, lang]);

  useEffect(() => {
    return () => {
      if (savedClipUrl) URL.revokeObjectURL(savedClipUrl);
      cancelAnimationFrame(animIdRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [savedClipUrl]);

  const startRecording = async () => {
    setErrorMsg('');
    setFeedback('');
    setTranscript('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const drawWave = () => {
        const canvas = waveCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        analyser.getByteFrequencyData(dataArray);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#FDF9F0';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const barWidth = canvas.width / dataArray.length;
        dataArray.forEach((val, i) => {
          const barH = Math.max(4, (val / 255) * (canvas.height - 8));
          ctx.fillStyle = val > 100 ? '#3D7A5A' : '#E07A5F';
          ctx.fillRect(i * barWidth + 2, (canvas.height - barH) / 2, Math.max(3, barWidth - 4), barH);
        });
        animIdRef.current = requestAnimationFrame(drawWave);
      };
      drawWave();

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        cancelAnimationFrame(animIdRef.current);
        stream.getTracks().forEach((t) => t.stop());
        audioCtx.close().catch(() => {});

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (savedClipUrl) URL.revokeObjectURL(savedClipUrl);
        const url = URL.createObjectURL(blob);
        setSavedClipUrl(url);

        const item: VoiceRecordingItem = {
          id: `voice-${Date.now()}`,
          childId,
          wordLabel: isZh ? `${word.chinese} (${word.english})` : `${word.english} (${word.chinese})`,
          spokenTranscript: transcript || (isZh ? word.chinese : word.english),
          createdAt: Date.now(),
          audioBlob: blob,
        };
        await mediaDb.saveVoice(item);
        playSuccessChime();
        onVoiceSuccess(15);
        setFeedback(
          isZh
            ? `太棒了！已保存“${word.chinese}”的跟读录音！`
            : `Wonderful voice recording saved for "${word.english}"!`
        );
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);

      // Optional browser SpeechRecognition for real-time word check
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (RecognitionCtor) {
        const rec = new RecognitionCtor();
        rec.lang = isZh || word.category === 'chinese' ? 'zh-CN' : 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (event) => {
          const said = event.results?.[0]?.[0]?.transcript || '';
          setTranscript(said);
        };
        rec.onerror = () => {};
        rec.start();
        recognitionRef.current = rec;
      }
    } catch {
      setErrorMsg(
        isZh
          ? '需要开启麦克风权限，才能录制宝宝的声音哦。'
          : 'Microphone permission is needed to record your child’s voice.'
      );
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const playOwnRecording = () => {
    if (!savedClipUrl) return;
    const audio = new Audio(savedClipUrl);
    audio.play().catch(() => {});
  };

  return (
    <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h4 className="text-base font-semibold text-[#2B241D]">
            {isZh ? '大声读出来 · 中文语音练习' : 'Say It Out Loud · Voice Practice'}
          </h4>
          <p className="text-xs text-[#6E6155] mt-0.5">
            {isZh
              ? `录下孩子读“${word.chinese}（${word.pinyin}）”的声音，保存给爸爸妈妈听。`
              : `Record your child saying “${word.phonicsParts.join('-')}” or “${word.chinese}” for parent review.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            isZh
              ? speakTeacher(`跟我一起读：${word.chinese}！${word.chinese}！你来试试看？`, 'zh-CN')
              : speakTeacher(
                  `Listen and repeat! ${word.english.toLowerCase()}! Now it is your turn. Can you say ${word.english.toLowerCase()}?`,
                  'en-US'
                )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[#F7F1E5] hover:bg-[#EFE4D1] text-xs font-medium text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Volume2 className="w-4 h-4 text-[#3D7A5A]" />
          {isZh ? '听示范读音' : 'Read Prompt Aloud'}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#E07A5F] hover:bg-[#C9654B] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            {isZh ? '点一下说话' : 'Tap to Speak'}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#2B241D] hover:bg-[#1E1914] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-4 h-4 fill-current" />
            {isZh ? '停止录音' : 'Stop Recording'}
          </button>
        )}

        <canvas
          ref={waveCanvasRef}
          width={260}
          height={44}
          className="w-full sm:w-56 h-11 rounded-xl border border-[#E8DFD1] bg-[#FDF9F0]"
        />

        {savedClipUrl && (
          <button
            type="button"
            onClick={playOwnRecording}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {isZh ? '听我的声音' : 'Play My Voice'}
          </button>
        )}
      </div>

      {transcript && (
        <p className="mt-2.5 text-xs text-[#3D7A5A] font-medium">
          {isZh ? `听到了：“${transcript}”` : `Heard: “${transcript}”`}
        </p>
      )}
      {feedback && (
        <p className="mt-2 text-xs text-[#3D7A5A] flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {feedback}
        </p>
      )}
      {errorMsg && <p className="mt-2 text-xs text-[#B91C1C]">{errorMsg}</p>}
    </div>
  );
};
