import { test, expect, abrirDemo, semErros, opcaoExportar } from './fixtures'

test.describe('Transações', () => {
  test('cria, edita e exclui uma transação', async ({ page }) => {
    await abrirDemo(page, '/transactions')
    await page.getByRole('button', { name: /nova transação|^nova$/i }).first().click()
    const modal = page.getByRole('dialog')
    await modal.getByLabel(/descrição/i).fill('Teste E2E mercado')
    await modal.getByLabel(/^valor/i).fill('42,50')
    await modal.getByRole('button', { name: /^salvar$/i }).click()
    await expect(page.getByText('Teste E2E mercado').first()).toBeVisible()

    await page.getByText('Teste E2E mercado').first().click()
    const edicao = page.getByRole('dialog')
    await edicao.getByLabel(/descrição/i).fill('Teste E2E feira')
    await edicao.getByRole('button', { name: /salvar/i }).click()
    await expect(page.getByText('Teste E2E feira').first()).toBeVisible()

    await page.getByText('Teste E2E feira').first().click()
    await page.getByRole('dialog').getByRole('button', { name: /^excluir$/i }).click()
    await page.getByRole('dialog').getByRole('button', { name: /excluir transação/i }).click()
    await expect(page.getByText('Teste E2E feira')).toHaveCount(0)
    await semErros(page)
  })

  // "Revisar agora" abre a fila só com o que veio do arquivo, não com tudo o que falta revisar
  test('importa o extrato e revisa só o que veio dele', async ({ page }) => {
    await abrirDemo(page, '/transactions?acao=importar')
    const modal = page.getByRole('dialog')
    // Na demo, qualquer PDF vira o extrato de exemplo
    await modal.locator('input[type=file]').setInputFiles({ name: 'extrato.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
    await modal.getByRole('button', { name: /^importar \d+ transaç/i }).click()
    await modal.getByRole('button', { name: /revisar agora/i }).click()

    // As 2 sem categoria do extrato de exemplo, e não as que a demonstração já tinha para revisar
    await expect(page.getByText('2 transações para revisar desta importação')).toBeVisible()
    await expect(page).toHaveURL(/[?&]batch=/)
    await expect(page.getByRole('combobox', { name: /^categoria de /i })).toHaveCount(2)

    // Com uma categoria escolhida, o rodapé separa o que o botão marca do que ainda falta
    await page.getByRole('combobox', { name: 'Categoria de Pix enviado · J. Almeida' }).selectOption({ label: 'Transferência' })
    await expect(page.getByText('1 ainda está sem categoria. Escolha na linha dela.')).toBeVisible()
    await page.getByRole('button', { name: 'Marcar 1 como revisada' }).click()
    await expect(page.getByText('1 transação para revisar desta importação')).toBeVisible()
    await expect(page.getByRole('button', { name: /^marcar \d+ como revisad/i })).toHaveCount(0)

    // Revisada a última, a fila vazia diz que acabou
    await page.getByRole('combobox', { name: 'Categoria de Estorno compra' }).selectOption({ label: 'Receita' })
    await expect(page.getByText(/ainda (está|estão) sem categoria/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Marcar 1 como revisada' }).click()
    await expect(page.getByText('Nada para revisar')).toBeVisible()
    await expect(page.getByText('Todas as transações desta importação foram revisadas.')).toBeVisible()
    await expect(page.getByText(/para revisar desta importação/)).toHaveCount(0)

    await page.getByRole('button', { name: 'Ver todas as transações' }).click()
    await expect(page.getByText(/desta importação/)).toHaveCount(0)
    await expect(page).not.toHaveURL(/[?&](batch|review)=/)
    await semErros(page)
  })

  const FORMATOS = [{ nome: /csv/i, ext: '.csv' }, { nome: /excel/i, ext: '.xlsx' }]
  for (const formato of FORMATOS) {
    test(`exporta ${formato.ext}`, async ({ page }) => {
      await abrirDemo(page, '/transactions')
      await page.getByRole('button', { name: /exportar/i }).first().click()
      const [arquivo] = await Promise.all([
        page.waitForEvent('download'),
        opcaoExportar(page, formato.nome).click(),
      ])
      expect(arquivo.suggestedFilename().startsWith('flowtrack-transacoes-')).toBe(true)
      expect(arquivo.suggestedFilename().endsWith(formato.ext)).toBe(true)
      await semErros(page)
    })
  }
})
