# Part of Odoo. See LICENSE file for full copyright and licensing details.
import lxml.html
import re

from lxml.etree import LIBXML_VERSION


# libxml2 >= 2.14.0 stopped implicitly wrapping plain text in <p> tags.
# We patch lxml.html parsers here to maintain compatibility across versions.
if LIBXML_VERSION >= (2, 14, 0):
    RE_STARTS_WITH_TAG = r'^\s*<[\w!-]'
    RE_STARTS_WITH_TAG_STR = re.compile(RE_STARTS_WITH_TAG)
    RE_STARTS_WITH_TAG_BYTES = re.compile(RE_STARTS_WITH_TAG.encode('ascii'))

    def _wrap_text_node(html):
        if isinstance(html, bytes):
            if not RE_STARTS_WITH_TAG_BYTES.match(html):
                return b"<p>%s</p>" % html.lstrip()
        else:
            if not RE_STARTS_WITH_TAG_STR.match(html):
                return "<p>%s</p>" % html.lstrip()
        return html

    for method_name in ('fromstring', 'document_fromstring'):
        if not hasattr(lxml.html, method_name):
            continue
        orig_method = getattr(lxml.html, method_name)
        def wrapper(html, *args, orig=orig_method, **kwargs):
            return orig(_wrap_text_node(html), *args, **kwargs)
        setattr(lxml.html, method_name, wrapper)
