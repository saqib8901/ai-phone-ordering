# Twilio Supported Speech Recognition Languages

According to Twilio docs, supported language codes are:

## Supported:
- `en-US` ✅ (English - US)
- `es-ES` ✅ (Spanish - Spain) 
- `es-MX` ✅ (Spanish - Mexico)
- `zh-CN` ✅ (Chinese - Mandarin)

## Current config/languages.json:
- en: `en-US` ✅
- es: `es-ES` ✅ 
- zh: `zh-CN` ✅

Language codes look correct!

## Possible Issues:

1. **Timing issue**: The gather might be created before langKey is updated
2. **Empty speech**: Spanish/Chinese speech might not be recognized, returns empty
3. **Twilio trial limitation**: Some trial accounts have limited language support
