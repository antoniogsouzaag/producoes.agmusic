import { NextRequest, NextResponse } from 'next/server'

const CONTACT_FROM = process.env.CONTACT_FROM_EMAIL || 'AG Music <site@agmusic.ia.br>'
const CONTACT_TO = process.env.CONTACT_TO_EMAIL || 'suporte@agmusic.ia.br'
const WHATSAPP_NUMBER = '5564993049853'
const SEND_TIMEOUT_MS = 10000

const readField = (body: Record<string, unknown>, field: string) =>
  typeof body[field] === 'string' ? (body[field] as string).trim() : ''

async function sendEmail(subject: string, text: string, replyTo: string): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: CONTACT_FROM, to: CONTACT_TO, reply_to: replyTo, subject, text }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    })

    // Só o código do erro: os dados de quem escreveu não vão para o registro.
    if (!response.ok) console.error(`[Contato] Envio recusado: ${response.status}`)
    return response.ok
  } catch (error) {
    console.error('[Contato] Falha no envio:', error instanceof Error ? error.name : 'desconhecida')
    return false
  }
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }

  const nome = readField(body, 'nome')
  const email = readField(body, 'email')
  const telefone = readField(body, 'telefone')
  const servico = readField(body, 'servico')
  const mensagem = readField(body, 'mensagem')

  if (!nome || !email || !servico || !mensagem) {
    return NextResponse.json({ error: 'Preencha nome, e-mail, serviço e mensagem.' }, { status: 400 })
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Confira o e-mail.' }, { status: 400 })
  }

  if (nome.length > 200 || email.length > 200 || telefone.length > 40 || servico.length > 100 || mensagem.length > 5000) {
    return NextResponse.json({ error: 'A mensagem passou do tamanho máximo.' }, { status: 400 })
  }

  const details = `Nome: ${nome}
Email: ${email}
Telefone: ${telefone || 'Não informado'}
Serviço: ${servico}

Mensagem:
${mensagem}`

  const sent = await sendEmail(
    `[Estúdio AG Music] ${servico}: ${nome}`.replace(/\s+/g, ' '),
    `Nova solicitação recebida pelo site.\n\n${details}`,
    email
  )

  if (sent) return NextResponse.json({ success: true })

  // Sem e-mail, o contato segue pelo WhatsApp com a mensagem já preenchida.
  const text = `Olá! Vim pelo site da AG Music.\n\n${details}`
  return NextResponse.json({
    success: false,
    whatsappLink: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`,
  })
}
