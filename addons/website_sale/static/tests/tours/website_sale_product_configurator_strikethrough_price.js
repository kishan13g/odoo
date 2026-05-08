import { registry } from '@web/core/registry';
import configuratorTourUtils from '@sale/js/tours/product_configurator_tour_utils';
import websiteConfiguratorTourUtils from '@website_sale/js/tours/product_configurator_tour_utils';
import * as wsTourUtils from '@website_sale/js/tours/tour_utils';

registry
    .category('web_tour.tours')
    .add('website_sale_product_configurator_strikethrough_price', {
        url: '/shop?search=Main product',
        steps: () => [
            ...wsTourUtils.addToCart({ productName: "Main product", search: false, expectUnloadPage: true }),
            configuratorTourUtils.assertProductPrice("Main product", '55.00'),
            websiteConfiguratorTourUtils.assertProductStrikethroughPrice("Main product", '110.00'),
            configuratorTourUtils.assertOptionalProductPrice("Optional product", '5.50'),
            websiteConfiguratorTourUtils.assertOptionalProductStrikethroughPrice(
                "Optional product", '10.00'
            ),
        ],
    })
    .add('website_sale_product_configurator_strikethrough_price_uom_change', {
        url: '/shop?search=Packaged product',
        steps: () => [
            {
                trigger: '.oe_product_cart:contains("Packaged product")',
                run: "hover && click .o_wsale_product_btn_primary",
            },
            configuratorTourUtils.assertProductPrice("Packaged product", '50.00'),
            websiteConfiguratorTourUtils.assertProductStrikethroughPrice(
                "Packaged product", '100.00'
            ),
            configuratorTourUtils.setProductUoM("Packaged product", "Pack of 6"),
            configuratorTourUtils.assertProductPrice("Packaged product", '300.00'),
            websiteConfiguratorTourUtils.assertProductStrikethroughPrice(
                "Packaged product", '600.00'
            ),
        ],
    });
