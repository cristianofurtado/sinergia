"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center px-4">
        <main className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-5 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-wider text-[#0e526c]">
            Serviço indisponível
          </p>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Ocorreu um erro interno
          </h1>
          <p className="text-slate-600 text-sm">
            Nossa equipe já pode verificar o ocorrido. Recarregue a página ou tente novamente em instantes.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center rounded-lg bg-[#0e526c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4156]"
          >
            Recarregar
          </button>
        </main>
      </body>
    </html>
  );
}
