{
    'name': "Stock - Product Expiry",
    'summary': 'Show the exipiration date on a package barcode',
    'description': "Show the exipiration date on a package barcode",
    'category': 'Supply Chain/Inventory',
    'depends': ['stock', 'product_expiry'],
    'data': [
        'report/report_package_barcode.xml',
    ],
    'auto_install': True,
    'author': 'Odoo S.A.',
    'license': 'LGPL-3',
}
