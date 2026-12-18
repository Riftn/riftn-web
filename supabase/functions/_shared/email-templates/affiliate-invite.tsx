/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Action, BroadcastShell, Fine, Lede, Title, accentLink } from './broadcast.tsx'

// A friend's invite, sent from the Affiliate page. Plain on purpose: who it is
// from, what Riftn is, how to join, the one button, and a footer that says why
// it arrived and that nothing else will follow. No tracking pixel, no list.
//
// The copy is kept in step with the preview on the Affiliate page (web
// `affiliateInvite.email.*`, app the same keys) so what people see is what
// their friends get.

export type AffiliateInviteLang = 'en' | 'es' | 'fr' | 'nl' | 'tr' | 'ar'

interface InviteCopy {
  friend: string
  subject: string
  lede: string
  how: string
  button: string
  linkLine: string
  footnote: string
}

export const AFFILIATE_INVITE_COPY: Record<AffiliateInviteLang, InviteCopy> = {
  en: {
    friend: 'A friend',
    subject: '{{name}} invited you to Riftn',
    lede: 'Riftn is where people create, share and earn together. {{name}} thinks you will like it here.',
    how: 'Joining takes a minute: open the invite, sign up with email, Google or a wallet, and you are in.',
    button: 'Accept the invite',
    linkLine: 'Or open this link:',
    footnote:
      '{{name}} asked us to send you this invite. We send at most one invite to an address every 30 days and never add you to a mailing list. Not interested? Just ignore this email.',
  },
  es: {
    friend: 'Un amigo',
    subject: '{{name}} te invitó a Riftn',
    lede: 'Riftn es donde la gente crea, comparte y gana junta. {{name}} cree que te va a gustar.',
    how: 'Unirte lleva un minuto: abre la invitación, regístrate con email, Google o una wallet, y listo.',
    button: 'Aceptar la invitación',
    linkLine: 'O abre este enlace:',
    footnote:
      '{{name}} nos pidió que te enviáramos esta invitación. Enviamos como máximo una invitación a cada dirección cada 30 días y nunca te añadimos a una lista de correo. ¿No te interesa? Ignora este email.',
  },
  fr: {
    friend: 'Un ami',
    subject: '{{name}} vous invite sur Riftn',
    lede: "Riftn, c'est l'endroit où l'on crée, partage et gagne ensemble. {{name}} pense que vous allez aimer.",
    how: "S'inscrire prend une minute : ouvrez l'invitation, inscrivez-vous avec un e-mail, Google ou un wallet, et c'est fait.",
    button: "Accepter l'invitation",
    linkLine: 'Ou ouvrez ce lien :',
    footnote:
      "{{name}} nous a demandé de vous envoyer cette invitation. Nous envoyons au plus une invitation par adresse tous les 30 jours et ne vous ajoutons jamais à une liste de diffusion. Pas intéressé ? Ignorez simplement cet e-mail.",
  },
  nl: {
    friend: 'Een vriend',
    subject: '{{name}} nodigt je uit voor Riftn',
    lede: 'Op Riftn maken, delen en verdienen mensen samen. {{name}} denkt dat je het hier leuk gaat vinden.',
    how: 'Meedoen duurt een minuut: open de uitnodiging, meld je aan met e-mail, Google of een wallet, en je bent binnen.',
    button: 'Uitnodiging accepteren',
    linkLine: 'Of open deze link:',
    footnote:
      '{{name}} vroeg ons je deze uitnodiging te sturen. We sturen hoogstens één uitnodiging per adres per 30 dagen en zetten je nooit op een mailinglijst. Geen interesse? Negeer deze e-mail gewoon.',
  },
  tr: {
    friend: 'Bir arkadaşın',
    subject: '{{name}} seni Riftn’e davet etti',
    lede: 'Riftn, insanların birlikte üretip paylaştığı ve kazandığı yer. {{name}} burayı seveceğini düşünüyor.',
    how: 'Katılmak bir dakika sürer: daveti aç, e-posta, Google veya bir cüzdanla kaydol, hepsi bu.',
    button: 'Daveti kabul et',
    linkLine: 'Ya da bu bağlantıyı aç:',
    footnote:
      '{{name}} bu daveti sana göndermemizi istedi. Bir adrese 30 günde en fazla bir davet göndeririz ve seni asla bir e-posta listesine eklemeyiz. İlgilenmiyor musun? Bu e-postayı yok say.',
  },
  ar: {
    friend: 'صديق',
    subject: '{{name}} دعاك إلى Riftn',
    lede: 'Riftn هو المكان الذي يبدع فيه الناس ويشاركون ويكسبون معًا. يعتقد {{name}} أنه سيعجبك.',
    how: 'الانضمام يستغرق دقيقة: افتح الدعوة، وسجّل بالبريد الإلكتروني أو Google أو محفظة، وهكذا تكون قد انضممت.',
    button: 'اقبل الدعوة',
    linkLine: 'أو افتح هذا الرابط:',
    footnote:
      'طلب منا {{name}} إرسال هذه الدعوة إليك. نرسل دعوة واحدة على الأكثر لكل عنوان كل 30 يومًا ولا نضيفك أبدًا إلى قائمة بريدية. لست مهتمًا؟ تجاهل هذه الرسالة فقط.',
  },
}

export function affiliateInviteCopy(lang: string | undefined): InviteCopy {
  return AFFILIATE_INVITE_COPY[(lang as AffiliateInviteLang) ?? 'en'] ?? AFFILIATE_INVITE_COPY.en
}

export function fillName(text: string, name: string): string {
  return text.split('{{name}}').join(name)
}

interface AffiliateInviteEmailProps {
  /** Who it is from; blank falls back to "A friend" in the email's language. */
  senderName: string
  /** The sender's own invite link (riftn.com/r/CODE?sub=email-invite). */
  inviteUrl: string
  lang: string
}

export const AffiliateInviteEmail = ({ senderName, inviteUrl, lang }: AffiliateInviteEmailProps) => {
  const copy = affiliateInviteCopy(lang)
  const name = senderName || copy.friend
  return (
    <BroadcastShell preview={fillName(copy.lede, name)} footnote={fillName(copy.footnote, name)}>
      <Title>{fillName(copy.subject, name)}</Title>
      <Lede>{fillName(copy.lede, name)}</Lede>
      <Lede>{copy.how}</Lede>
      <Action href={inviteUrl}>{copy.button}</Action>
      <Fine>
        {copy.linkLine}{' '}
        <a href={inviteUrl} style={accentLink}>
          {inviteUrl}
        </a>
      </Fine>
    </BroadcastShell>
  )
}

export default AffiliateInviteEmail
