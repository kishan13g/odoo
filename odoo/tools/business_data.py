from stdnum import get_cc_module
from stdnum.util import clean


def split_vat(vat, country_code=None):
    """
    Return Country Code and VAT number without country prefix.

    This method is a generic utility that:
    - Accepts a VAT number as input
    - Optionally accepts a country code
    - Uses stdnum when possible for normalization
    - Falls back to simple prefix stripping

    :param vat: VAT number (string)
    :param country_code: ISO country code (string, optional)
    :return: VAT without country prefix (string) and Country Code (String)
    """
    country_code = (country_code or '').upper()

    if not vat or vat in {'/', 'na', 'NA'}:
        return country_code, ''

    excluded_country_codes = ['SM']

    # Try stdnum normalization
    if country_code and country_code not in excluded_country_codes:  # Some countries (e.g., 'SM') are not fully supported by stdnum VAT modules and may fail normalization, so we skip compact and use simple prefix stripping.
        try:
            return country_code, get_cc_module(country_code, 'vat').compact(vat)
        except Exception:  # noqa: BLE001
            pass

    # Normalize VAT (this replaces .replace logic everywhere)
    vat = clean(vat, ' .-').upper()

    # Fallback: strip prefix
    if country_code and vat.startswith(country_code):
        return country_code, vat[len(country_code):]

    if not country_code and vat[:2].isalpha():
        return vat[:2], vat[2:]

    return '', vat
