import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box,
  Button,
  Container,
  CssBaseline,
  Divider,
  MenuItem,
  Paper,
  Stack,
  TextField,
  ThemeProvider,
  Typography,
} from '@mui/material'
import { NextIntlClientProvider } from 'next-intl'

import { InstagramPostEditor } from '@modules/instagram/components/InstagramPostEditor'
import { getLocalizedTheme } from '@shared/theme/localized-theme'
import pt from '@/i18n/messages/pt-BR/properties.json'
import en from '@/i18n/messages/en-US/properties.json'
import es from '@/i18n/messages/es-ES/properties.json'
import { styles } from './demo.styles'
import type { InstagramPhotoCrop } from '@shared/contracts/instagram/photo-crop.types'

const catalogs = { 'pt-BR': pt, 'en-US': en, 'es-ES': es }
const photos = [
  { url: '/photos/landscape.jpg', label: 'Paisagem · 16:9' },
  { url: '/photos/portrait.jpg', label: 'Retrato · 3:4' },
  { url: '/photos/square.jpg', label: 'Quadrado · 1:1' },
]
const images = photos.map(({ url }) => url)

function Demo() {
  const [locale, setLocale] = useState<keyof typeof catalogs>('pt-BR')
  const [selected, setSelected] = useState(images)
  const [crops, setCrops] = useState<InstagramPhotoCrop[]>([])
  const [caption, setCaption] = useState(
    'Seu próximo imóvel começa com uma boa escolha. Conheça os detalhes e agende uma visita.',
  )
  const [showOriginals, setShowOriginals] = useState(false)
  const [mobile, setMobile] = useState(false)
  const embedded = new URLSearchParams(window.location.search).has('embedded')
  const embeddedLocale = new URLSearchParams(window.location.search).get('locale')
  const activeLocale =
    embedded && embeddedLocale && embeddedLocale in catalogs
      ? (embeddedLocale as keyof typeof catalogs)
      : locale

  return (
    <NextIntlClientProvider
      locale={activeLocale}
      messages={{ properties: catalogs[activeLocale] }}
      timeZone="America/Sao_Paulo"
    >
      <ThemeProvider theme={getLocalizedTheme(activeLocale)}>
        <CssBaseline />
        <Container maxWidth="md" sx={styles.container}>
          {!embedded && (
            <Stack spacing={2} sx={styles.header}>
              <Typography variant="overline" color="primary">
                Ketris · Demonstração local
              </Typography>
              <Typography variant="h3">Revise o enquadramento antes de publicar</Typography>
              <Typography color="text.secondary">
                Fotos de exemplo geradas a partir de uma imagem do projeto. Esta demo não envia
                publicações.
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                <TextField
                  select
                  size="small"
                  label="Idioma do editor"
                  value={locale}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value === 'pt-BR' || value === 'en-US' || value === 'es-ES')
                      setLocale(value)
                  }}
                  sx={styles.language}
                >
                  <MenuItem value="pt-BR">Português</MenuItem>
                  <MenuItem value="en-US">English</MenuItem>
                  <MenuItem value="es-ES">Español</MenuItem>
                </TextField>
                <Button
                  variant={mobile ? 'contained' : 'outlined'}
                  onClick={() => setMobile(!mobile)}
                >
                  {mobile ? 'Voltar ao desktop' : 'Ver no celular'}
                </Button>
                <Button onClick={() => setShowOriginals(!showOriginals)}>
                  {showOriginals ? 'Ocultar originais' : 'Comparar com originais'}
                </Button>
              </Stack>
            </Stack>
          )}
          {mobile && !embedded ? (
            <Box sx={styles.phone}>
              <Box
                component="iframe"
                title="Editor em uma tela de celular"
                src={`/?embedded=1&locale=${locale}`}
                sx={styles.iframe}
              />
            </Box>
          ) : (
            <Paper variant="outlined" sx={styles.editor}>
              <Stack spacing={2}>
                <Typography variant="h5">{catalogs[activeLocale].instagram.reviewPost}</Typography>
                <InstagramPostEditor
                  crops={crops}
                  onCropsChange={setCrops}
                  images={images}
                  selected={selected}
                  caption={caption}
                  onSelectionChange={setSelected}
                  onCaptionChange={setCaption}
                />
              </Stack>
            </Paper>
          )}
          {showOriginals && !embedded && (
            <Stack spacing={2} sx={styles.originals}>
              <Divider />
              <Typography variant="h5">Antes do enquadramento</Typography>
              <Typography color="text.secondary">
                Compare estas imagens com as miniaturas do editor. Use Editar enquadramento para
                escolher o canto que deseja destacar em cada foto.
              </Typography>
              <Box sx={styles.originalGrid}>
                {photos.map(({ url, label }) => (
                  <Stack key={url} spacing={1}>
                    <Typography variant="body2">{label}</Typography>
                    <Box
                      component="img"
                      src={url}
                      alt={`Original: ${label}`}
                      sx={styles.originalImage}
                    />
                  </Stack>
                ))}
              </Box>
            </Stack>
          )}
        </Container>
      </ThemeProvider>
    </NextIntlClientProvider>
  )
}

createRoot(document.getElementById('root')!).render(<Demo />)
