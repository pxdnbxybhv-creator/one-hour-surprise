#!/usr/bin/env python3
"""Subset an installed, OFL-licensed Noto Serif CJK SC 2.003 to the game's actual written characters."""
from pathlib import Path
from fontTools.ttLib import TTCollection
from fontTools import subset
from fontTools.ttLib.tables._n_a_m_e import NameRecord
ROOT=Path(__file__).resolve().parents[1]
chars=set(chr(i) for i in range(32,127));chars.update('〇一二三四五六七八九十百千年月日点分时灯火※·→←…—–「」『』【】《》。，？！、；：（）%')
for p in ROOT.iterdir():
    if p.suffix in {'.html','.js','.css','.md'} and p.name!='sw.js':chars.update(p.read_text(encoding='utf-8'))
chars={c for c in chars if c.isprintable()}
for style in ['Regular','Bold']:
    source=Path('/usr/share/fonts/opentype/noto/NotoSerifCJK-'+style+'.ttc')
    if not source.is_file():raise SystemExit('Install the OFL Noto Serif CJK SC font first')
    font=TTCollection(source).fonts[2]
    opts=subset.Options();opts.flavor='woff2';opts.name_IDs=['*'];opts.name_languages=['*'];opts.layout_features=['kern','liga','locl'];opts.hinting=False;opts.drop_tables+=['DSIG'];opts.recalc_bounds=True
    sub=subset.Subsetter(options=opts);sub.populate(text=''.join(sorted(chars)));sub.subset(font)
    # Rename the redistributed modified subset while preserving copyright and license entries.
    newnames={1:'Lantern Serif',2:style,3:'LanternSerif-'+style+'-subset',4:'Lantern Serif '+style,6:'LanternSerif-'+style,16:'Lantern Serif',17:style,18:'Lantern Serif '+style}
    for n in font['name'].names:
        if n.nameID in newnames:
            try:n.string=newnames[n.nameID].encode(n.getEncoding())
            except (UnicodeEncodeError,LookupError):pass
    # CFF PostScript internal names need to agree with the new family.
    try:
        cff=font['CFF '].cff;top=cff.topDictIndex[0];cff.fontNames=['LanternSerif-'+style];top.FamilyName='Lantern Serif';top.FullName='Lantern Serif '+style
    except (KeyError,AttributeError):pass
    font.flavor='woff2';dest=ROOT/'assets'/('lantern-serif-'+style.lower()+'.woff2');font.save(dest)
    print(dest.name,dest.stat().st_size,'bytes',len(font.getBestCmap()),'mapped codepoints')
