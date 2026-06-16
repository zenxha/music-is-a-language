# Presenter photos

Drop headshots for the presenter intro slides here, e.g. `aki.jpg`, `ren.jpg`,
`mika.jpg`. Portrait orientation works best (they're cropped to fill the frame).

To use one, open `index.html` (and/or `toolkit.html`) and replace the placeholder
slot on that presenter's slide:

```html
<!-- before -->
<div class="bio-photo"><span class="ph-lab">[ photo ]</span></div>

<!-- after -->
<img class="bio-photo" src="photos/aki.jpg" alt="Aki" />
```

The same three presenter slides appear in both decks, so update both files if you
want the photos in both.
