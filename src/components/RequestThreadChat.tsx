import { useEffect, useState } from 'react';
import { Lock, MessageSquare, Send } from 'lucide-react';
import { sendRequestMessage, subscribeRequestMessages } from '../lib/firestoreService.ts';
import {
  requestMessageInputSchema,
  type Lang,
  type RequestMessage,
  type RequestResponse,
  type RequestStatus,
} from '../shared/contracts.ts';
import { getTranslation } from '../shared/i18n.ts';

interface RequestThreadChatProps {
  lang: Lang;
  response: RequestResponse;
  requestStatus: RequestStatus;
  currentUserUid: string;
  currentUserName: string;
  currentUserRole: 'customer' | 'worker';
  peerName: string;
}

export function RequestThreadChat({
  lang,
  response,
  requestStatus,
  currentUserUid,
  currentUserName,
  currentUserRole,
  peerName,
}: RequestThreadChatProps) {
  const t = getTranslation(lang);
  const [messages, setMessages] = useState<RequestMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsub = subscribeRequestMessages(
      response.id,
      (list) => setMessages(list),
      () => {
        // Silently ignore listener permission errors if thread is unavailable
      },
    );
    return unsub;
  }, [response.id]);

  const isOpen = requestStatus === 'open';

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOpen) return;
    const parsed = requestMessageInputSchema.safeParse({ text });
    if (!parsed.success) {
      setError('Enter a message.');
      return;
    }
    setSending(true);
    try {
      await sendRequestMessage(
        response.id,
        response.requestId,
        currentUserUid,
        currentUserName,
        currentUserRole,
        parsed.data.text,
      );
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-3 pt-3 border-t border-[#e5e6df] space-y-2.5">
      <div className="flex items-center justify-between text-[11px] text-[#5e6d67]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#172b26]">
          <MessageSquare className="w-3.5 h-3.5 text-[#176b50]" />
          <span>
            {t.privateChatLabel} · {peerName}
          </span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Lock className="w-3 h-3" />
          <span>1-to-1</span>
        </span>
      </div>

      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
        <div className="rounded-lg bg-white border border-[#e5e6df] px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-2 mb-0.5 text-[11px] text-[#5e6d67]">
            <span className="font-semibold text-[#172b26]">{response.workerName}</span>
            <span>Initial response</span>
          </div>
          <p className="text-[#172b26]">{response.message}</p>
        </div>

        {messages.map((msg) => {
          const isMine = msg.senderUid === currentUserUid;
          return (
            <div
              key={msg.id}
              className={`rounded-lg px-3 py-2 text-xs border ${
                isMine
                  ? 'bg-[#e6f1eb] border-[#c3dfd0] text-[#172b26] ml-4'
                  : 'bg-white border-[#e5e6df] text-[#172b26] mr-4'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-0.5 text-[11px] text-[#5e6d67]">
                <span className="font-semibold text-[#172b26]">{msg.senderName}</span>
                <span>{msg.senderRole === 'worker' ? 'Service Professional' : 'Customer'}</span>
              </div>
              <p>{msg.text}</p>
            </div>
          );
        })}
      </div>

      {isOpen ? (
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message ${peerName} privately...`}
            className="flex-1 rounded-lg border border-[#e5e6df] bg-white px-3 py-2 text-xs text-[#172b26] focus:outline-none focus:border-[#176b50]"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="w-3 h-3" />
            <span>{t.sendMessageBtn}</span>
          </button>
        </form>
      ) : (
        <p className="text-[11px] text-[#5e6d67]">
          New 1-to-1 messages are closed because this request is no longer Open.
        </p>
      )}
      {error && <p className="text-[11px] text-red-700">{error}</p>}
    </div>
  );
}
