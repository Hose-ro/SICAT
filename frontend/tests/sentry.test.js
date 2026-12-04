import { describe, expect, it } from 'vitest'
import { iniciarSentry, limpiarEvento, limpiarMiga } from '../src/lib/sentry'

describe('Sentry', () => {
  it('sin DSN no inicia nada', () => {
    expect(iniciarSentry()).toEqual({})
  })

  it('quita cuerpo, cookies, encabezados, query y usuario del evento', () => {
    const evento = limpiarEvento({
      request: {
        url: 'https://sicat/restablecer?token=secreto#x',
        data: { password: 'x' },
        cookies: { a: 'b' },
        headers: { Authorization: 'Bearer y' },
        query_string: 'token=secreto',
      },
      user: { email: 'a@b.c' },
    })
    expect(evento).toEqual({ request: { url: 'https://sicat/restablecer' } })
  })

  it('quita la query de las migas de navegación y fetch', () => {
    expect(
      limpiarMiga({ category: 'navigation', data: { from: '/a?token=1', to: '/verificar?token=2' } }).data,
    ).toEqual({ from: '/a', to: '/verificar' })
    expect(limpiarMiga({ category: 'fetch', data: { url: '/api/x?code=9', method: 'GET' } }).data).toEqual({
      url: '/api/x',
      method: 'GET',
    })
  })
})
