import { Thread } from "@mail/core/common/thread_model";

import { patch } from "@web/core/utils/patch";

patch(Thread.prototype, {
    setup() {
        super.setup();
        this.selectedRating = false;
    },

    getFetchParams() {
        const params = super.getFetchParams(...arguments);
        if (this.store.isRatingChatter) {
            params["rating_include"] = true;
            if (this.store.isReviewChatter && this.selectedRating) {
                params["rating_value"] = this.selectedRating;
            }
        }
        return params;
    },
});
