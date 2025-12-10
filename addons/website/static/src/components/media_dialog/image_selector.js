import { Domain } from "@web/core/domain";
import { patch } from "@web/core/utils/patch";
import { ImageSelector as HtmlImageSelector } from "@html_editor/main/media/media_dialog/image_selector";

patch(HtmlImageSelector.prototype, {
    get attachmentsDomain() {
        const domain = super.attachmentsDomain;
        domain.push("|", ["url", "=", false], "!", ["url", "=like", "/web/image/website.%"]);
        domain.push(["key", "=", false]);

        const websiteId = this.env.services.website?.currentWebsiteId;
        if (!websiteId) {
            return domain;
        }

        // Hide website binary-field attachments (logo, favicon, ...). The
        // bound logo is a downscaled copy of its upload; showing it would
        // duplicate the picture blurry. Needed for the header logo dialog
        // too, where the base domain (res_model=website) pulls them in.
        const regular = Domain.and([
            domain,
            ["!", "&", ["res_model", "=", "website"], ["res_field", "!=", false]],
        ]);
        // Show the actual uploaded files (current/previous logos), kept as
        // standalone website attachments without `res_field`.
        const websiteImages = new Domain([
            "&",
            "&",
            ["res_model", "=", "website"],
            ["res_id", "=", websiteId],
            ["res_field", "=", false],
        ]);
        return Domain.or([websiteImages, regular]).toList();
    },
});

patch(HtmlImageSelector, {
    mediaExtraClasses: [...HtmlImageSelector.mediaExtraClasses, "social_media_img"],
});
