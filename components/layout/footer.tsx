import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ShieldCheck, MapPin } from "lucide-react";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[#0e526c] bg-[#072430] text-slate-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 sm:gap-10">
          {/* Brand Column */}
          <div className="sm:col-span-2 space-y-3.5">
            <Link href="#inicio" className="inline-block">
              <Image
                src="/logo-horizontal-dark.png"
                alt="Grupo Energia Prospectar"
                width={194}
                height={60}
                sizes="(max-width: 640px) 143px, 155px"
                className="h-11 sm:h-12 w-auto object-contain"
              />
            </Link>
            <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed max-w-sm">
              Plataforma de gestão de Energia e ecossistema para clientes B2B e consultores em todo o Brasil.
            </p>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 pt-0.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Conforme a Lei Federal nº 14.300/2022 (Marco Legal da GD)</span>
            </div>
          </div>

          {/* Quick Navigation */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-white uppercase tracking-wider">
              Navegação
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm">
              <li>
                <a href="#inicio" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Início
                </a>
              </li>
              <li>
                <a href="#como-funciona" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Como Funciona
                </a>
              </li>
              <li>
                <a href="#tabela-descontos" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Tabela de Descontos
                </a>
              </li>
              <li>
                <a href="#assine-energia" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Assine sua Energia
                </a>
              </li>
              <li>
                <a href="#contato" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Contato com a Equipe
                </a>
              </li>
            </ul>
          </div>

          {/* Consultores Regionais */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-white uppercase tracking-wider">
              Especialistas em Energia
            </p>
            <ul className="space-y-2.5 text-xs text-slate-300">
              <li>
                <strong className="text-white block font-semibold">Cristiano Furtado</strong>
                <a href="tel:+5571987822230" className="inline-block py-1 text-sky-200 hover:text-white transition-colors">
                  +55 (71) 98782-2230 (BA / Nordeste)
                </a>
              </li>
              <li>
                <strong className="text-white block font-semibold">Renata Cereser</strong>
                <a href="tel:+5511972274060" className="inline-block py-1 text-sky-200 hover:text-white transition-colors">
                  +55 (11) 97227-4060 (SP / Sudeste)
                </a>
              </li>
              <li>
                <strong className="text-white block font-semibold">Dani Fritzen</strong>
                <a href="tel:+5551980584545" className="inline-block py-1 text-sky-200 hover:text-white transition-colors">
                  +55 (51) 98058-4545 (RS / Sul)
                </a>
              </li>
              <li>
                <strong className="text-white block font-semibold">Eliene Matos</strong>
                <a href="tel:+5511966413480" className="inline-block py-1 text-sky-200 hover:text-white transition-colors">
                  +55 (11) 96641-3480 (SP / Sudeste)
                </a>
              </li>
              <li>
                <strong className="text-white block font-semibold">Cleunes Lavratti</strong>
                <a href="tel:+5565996097884" className="inline-block py-1 text-sky-200 hover:text-white transition-colors">
                  +55 (65) 99609-7884 (MT / Centro-Oeste)
                </a>
              </li>
            </ul>
          </div>

          {/* Institutional & Trust Pages */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-white uppercase tracking-wider">
              Institucional
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300">
              <li>
                <Link href="/sobre" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Sobre a Empresa
                </Link>
              </li>
              <li>
                <Link href="/contato" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Canais de Contato
                </Link>
              </li>
              <li>
                <Link href="/privacidade" className="inline-block py-1 text-slate-300 hover:text-white transition-colors">
                  Política de Privacidade (LGPD)
                </Link>
              </li>
              <li className="flex items-start gap-2 pt-1.5 text-xs">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Atendimento Nacional B2B &amp; B2C</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-3">
          <p>© {currentYear} Energia Prospectar. Todos os direitos reservados.</p>
          <p className="text-[11px] text-slate-400">
            Geração Distribuída e Mercado Livre de Energia Elétrica.
          </p>
        </div>
      </div>
    </footer>
  );
}
