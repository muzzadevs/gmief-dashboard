"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bot, LoaderCircle, Send, Sparkles } from "lucide-react";

type Message = {
  role: "assistant" | "user";
  content: string;
};

export default function AsistenteIaPage() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hola, puedo ayudarte a consultar datos de iglesias, zonas, ministerios y su historial. ¿Qué quieres saber?",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const questionInputRef = useRef<HTMLTextAreaElement>(null);
  const restoreInputFocusRef = useRef(false);

  useEffect(() => {
    if (sending || !restoreInputFocusRef.current) return;
    restoreInputFocusRef.current = false;
    if (!window.matchMedia("(min-width: 768px) and (pointer: fine)").matches) return;

    const frame = requestAnimationFrame(() => questionInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [sending]);

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentQuestion = question.trim();
    if (!currentQuestion || sending) return;

    setQuestion("");
    setError(null);
    restoreInputFocusRef.current = true;
    setMessages((current) => [...current, { role: "user", content: currentQuestion }]);
    setSending(true);

    try {
      const history = messages.slice(1).slice(-8);
      const response = await fetch("/api/asistente-ia/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: currentQuestion, history }),
      });
      const data: unknown = await response.json();
      const answer =
        typeof data === "object" && data !== null && "answer" in data
          ? data.answer
          : undefined;
      if (
        !response.ok ||
        typeof answer !== "string"
      ) {
        const message =
          typeof data === "object" && data !== null && "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "No se pudo obtener una respuesta.";
        const requestId =
          typeof data === "object" && data !== null && "requestId" in data &&
          typeof data.requestId === "string"
            ? data.requestId
            : null;
        throw new Error(requestId ? `${message} (ref. ${requestId})` : message);
      }
      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer },
      ]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo conectar con el asistente."
      );
    } finally {
      setSending(false);
      requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }));
    }
  }

  return (
    <main className="min-h-screen min-h-dvh flex flex-col px-3 py-4 sm:px-6">
      <header className="mx-auto flex w-full max-w-4xl items-center gap-3 rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100"
          aria-label="Volver al menú principal"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
          <Bot className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-800">Asistente IA</h1>
          <p className="text-xs text-slate-500">Consultas en lenguaje natural sobre GMIEF</p>
        </div>
        <Sparkles className="ml-auto h-5 w-5 text-violet-500" aria-hidden="true" />
      </header>

      <section
        className="mx-auto mt-4 flex w-full max-w-4xl flex-1 flex-col overflow-hidden rounded-2xl border border-white/60 bg-white/75 shadow-sm backdrop-blur"
        aria-label="Conversación con el asistente"
      >
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <p
                className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[80%] ${
                  message.role === "user"
                    ? "rounded-br-md bg-violet-600 text-white"
                    : "rounded-bl-md bg-slate-100 text-slate-800"
                }`}
              >
                {message.content}
              </p>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Consultando los datos…
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={submitQuestion} className="border-t border-slate-200 bg-white/80 p-3 sm:p-4">
          <label htmlFor="assistant-question" className="sr-only">
            Escribe tu pregunta
          </label>
          <div className="flex items-end gap-2">
            <textarea
              id="assistant-question"
              ref={questionInputRef}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={1500}
              rows={2}
              placeholder="Ej.: ¿Cúantas zonas hay en España?"
              className="max-h-36 min-h-12 flex-1 resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={!question.trim() || sending}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Enviar pregunta"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
