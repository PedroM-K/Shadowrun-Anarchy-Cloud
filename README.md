# Shadowrun: Anarchy Cloud

Gerenciador de fichas para *Shadowrun: Anarchy* com sincronização em nuvem, campanhas por link de convite e rolagens em tempo real — disponível na web (PWA) e como app desktop via Electron.

Demo: https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/

---

## O que tem no projeto

- Criação e edição completa de fichas de Runners (atributos, perícias, amps, sombras, equipamentos e anotações).
- Contas na nuvem com **Supabase** para manter fichas salvas entre dispositivos.
- Campanhas com link de convite e compartilhamento de rolagens em tempo real.
- Suporte offline (Service Worker / PWA) e empacotamento desktop com **Electron**.

---

## Rodar localmente

Requer **Node.js** e **Python 3** (para o script de bundle).

```bash
npm install
npm run bundle
```

Para abrir a versão desktop (Electron):

```bash
npm run dev
```

Para rodar os testes do sistema:

```bash
npm test
```

Para gerar o executável portátil no Windows:

```bash
npm run build:portable
```

---

## Stack

JavaScript, HTML, CSS, Supabase, Electron e Python (build/ícones).

---

## Licença

Consulte [LICENSE.md](./LICENSE.md) e [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md). Projeto independente de fã, sem afiliação oficial com a Catalyst Game Labs ou Topps.

**Autor:** [Pedro Moreira de Souza](https://github.com/PedroM-K)
