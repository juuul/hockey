import PocketBase, { ClientResponseError, LocalAuthStore, RecordModel } from 'pocketbase'
import { OPSLAG } from './opslag'
import { toestelId } from './live'


export const pb = new PocketBase(import.meta.env.VITE_SERVER ?? (import.meta.env.MODE === 'test' ? 'https://serverbot.taild1b3c5.ts.net/test' : 'https://serverbot.taild1b3c5.ts.net'), new LocalAuthStore(`${OPSLAG}_auth`))
pb.autoCancellation(false)
// Bij inloggen en de inlog verversen een willekeurig toestel-id meesturen (geen naam of IP): zo telt 'Gebruik per team'
// ook hoeveel toestellen via de meekijklink meekijken (die delen samen één gastaccount)
pb.beforeSend = (url, options) => {
  const body = options.body
  if (/\/auth-(with-password|refresh)$/.test(url.split('?')[0]) && (body == null || (typeof body === 'object' && !(body instanceof FormData)))) {
    options.body = { ...(body ?? {}), toestel: toestelId(OPSLAG) }
  }
  return { url, options }
}

export type Rol = 'beheerder' | 'kijker'
export const ROL_VELD: Record<Rol, 'beheerders' | 'kijkers'> = { beheerder: 'beheerders', kijker: 'kijkers' }
export const ROL_TEKST: Record<Rol, string> = { beheerder: 'Beheerder', kijker: 'Kijker' }
export const ROL_UITLEG: Record<Rol, string> = {
  beheerder: 'mag alles bijhouden en regelen',
  kijker: 'kijkt alleen mee',
}

export interface Gebruiker extends RecordModel { email: string; name: string; superadmin: boolean; teamaanmeldingen?: boolean; gast?: boolean; kinderen?: Record<string, string[]> | null }
export interface Team extends RecordModel {
  naam: string
  planningKalenders?: string[] | null
  officieelTeam?: string
  vindbaar?: boolean
  omgevingNaam?: string
  beheerders: string[]
  kijkers: string[]
  kijklink?: string
  instellingen?: Partial<TeamInstellingen> | null
  expand?: { beheerders?: Gebruiker[]; kijkers?: Gebruiker[]; officieelTeam?: { bronId: string; clubBronId?: string; pouleId?: string; spelvorm?: string; seizoen?: string; leeftijd?: string } }
}
// Standaard per team: bij een uit- of thuiswedstrijd is (geen) spelbegeleiding van ons nodig
export interface TeamInstellingen { uitGeenBegeleiding: boolean; thuisGeenBegeleiding: boolean; begeleidingThuis?: number | null; begeleidingUit?: number | null; begeleidingVeldjes?: 1 | 2; doelpuntenBijhouden: boolean; speeltijdBijhouden: boolean }
export const STANDAARD_INSTELLINGEN: TeamInstellingen = { uitGeenBegeleiding: false, thuisGeenBegeleiding: false, doelpuntenBijhouden: false, speeltijdBijhouden: true }

export interface Uitnodiging extends RecordModel { team: string; email: string; rol: Rol }

export const rolIn = (team: Team, userId: string): Rol | null =>
  team.beheerders?.includes(userId) ? 'beheerder' : team.kijkers?.includes(userId) ? 'kijker' : null

// Adres van deze app (test of live), voor de links in uitnodigingsmails
export const appAdres = () => window.location.origin + window.location.pathname.replace(/index\.html$/, '')

export function foutTekst(fout: unknown): string {
  if (fout instanceof ClientResponseError) {
    if (fout.status === 0) return 'Geen verbinding met de server. Probeer het later nog eens.'
    const velden = Object.values(fout.response?.data ?? {}) as { message?: string }[]
    return fout.response?.message && !velden.length ? fout.response.message : velden[0]?.message ?? fout.message
  }
  return String(fout)
}

// Meekijklink: een gast-account per team (zie pb_hooks). In de link staan team-id en het geheime wachtwoord
export const gastEmail = (teamId: string) => `kijk-${teamId}@meekijken.invalid`
export const kijkLink = (teamId: string, token: string) => `${appAdres()}#kijk=${teamId}.${token}`

export async function haalKijkLink(teamId: string, vernieuw = false): Promise<string> {
  return haalAanvraagLink(teamId, vernieuw)
}

// Aanmeldlink voor ouders: '<teamId>.<token>'. Alleen beheerders maken of vernieuwen hem
export async function haalAanvraagLink(teamId: string, vernieuw = false): Promise<string> {
  const r = await pb.send<{ token: string }>(`/api/hockey/aanvraaglink/${teamId}`, { method: 'POST', body: { vernieuw } })
  return `${appAdres()}#aanvraag=${teamId}.${r.token}`
}
