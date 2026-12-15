# Public Source Privacy Check

Checked on 2026-12-15 after the blog and media update. No repository was created or published by this check.

## Results

- `pnpm verify:privacy` passed for the selected public source files, including Markdown, HTML, source text, subtitles and image/video metadata.
- `pnpm verify:publication` passed for source selection, common credential patterns and relative Markdown links.
- No private home-directory paths, session-log names, common API-token patterns or private-key headers were found in the selected text.
- Email domains found in source are test/example domains. Public screenshots and videos use synthetic acceptance accounts, content and tokens, not login credentials or customer data.
- The two older public screenshots had screenshot-software EXIF/text metadata. Those chunks were removed; decoded RGBA pixels were compared before and after and remained identical. The four screenshot/preview PNG files have no EXIF/text chunks. An additional generated blog cover is included in subsequent scans and is labeled as a title composition, not raw evidence.
- Public MP4 files contain only standard container/encoder metadata keys in the checked format tags.

Private runtime state, actual environment files, credentials, raw acceptance recordings/logs and internal historical material are excluded by the public-source selection. The blog's layout-generation scripts and browser screenshots remain in ignored `.acceptances/`, outside that selection.

## Attribution Retained

`LICENSE` still contains `Copyright (c) 2026 Kratos`. This is existing public copyright attribution, not a credential. It has not been removed or changed. Review this name before publication if author anonymity is a requirement.

## Limits

This is a pattern scan and selected-media metadata review, not a comprehensive security audit or a guarantee that every kind of personal information has been detected. Review the actual release package and visible media before uploading. CSDN and the eventual GitHub host may add their own metadata after upload.

The application remains experimental and has no CLI execution sandbox. A privacy check does not make it suitable for untrusted public deployment.
