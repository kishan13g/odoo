import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { renderToMarkup } from "@web/core/utils/render";
import { ReturnOrderDialog } from "@sale_stock/return_order_dialog/return_order_dialog";

patch(ReturnOrderDialog.prototype, {

    /**
     * @override
     * Add a download shipping label button in the confirmation dialog if there is only one picking
     * with a shipping label.
     */
     _getConfirmationDialogProps(selectedLines) {
        let dialogProps = super._getConfirmationDialogProps(selectedLines);
        const isSinglePickingWithLabel = (
            selectedLines.length > 0
            && selectedLines.every(
                line => line.picking_id === selectedLines[0].picking_id
            )
            && !!selectedLines[0].shipping_label_url

        );
        // Don't display shiping label button for multiple pickings
        if (isSinglePickingWithLabel) {
            dialogProps = {
                ...dialogProps,
                body: renderToMarkup("sale_stock.ReturnLabelBody", {
                    ...this._getReturnLabelBodyProps(),
                    isSinglePickingWithLabel: isSinglePickingWithLabel,
                }),
                // Used cancel button as downloading shipping label button
                cancelLabel: _t("Download Shipping Label"),
                cancel: () => this._downloadShippingLabel(selectedLines[0].shipping_label_url),
            }
        }

        return dialogProps;
    },

    _downloadShippingLabel(shipping_label_url) {
        window.open(shipping_label_url, "_blank");
        this.props.close();
    }

});
