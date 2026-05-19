import { registry } from "@web/core/registry";
import { CarouselEdit } from "@website/interactions/carousel/carousel.edit";

export class CarouselMultipleEdit extends CarouselEdit {
    static selector = ".s_carousel_multiple";

    dynamicContent = {
        ...this.dynamicContent,
        _window: { "t-on-resize": this.debounced(this.onResize, 100) },
    };

    setup() {
        super.setup();
        this.nbItems = this.el.querySelectorAll(".carousel-item").length;
        this.nbDisplayedSlides = Number(
            getComputedStyle(this.el).getPropertyValue("--carousel-multiple-items-per-slide")
        );
    }

    onControlClick(ev) {
        const maxIndicator = this.nbItems - this.nbDisplayedSlides;

        const indicatorEls = [...this.el.querySelectorAll(".carousel-indicators > *")];
        const activeIndicatorEl = this.el.querySelector(".carousel-indicators > .active");
        const activeIndex = indicatorEls.indexOf(activeIndicatorEl);

        // Compute to which slide the carousel will slide.
        const controlEl = ev.currentTarget;
        let direction;
        if (controlEl.classList.contains("carousel-control-prev")) {
            direction = activeIndex === 0 ? maxIndicator : activeIndex - 1;
        } else if (controlEl.classList.contains("carousel-control-next")) {
            direction = activeIndex === maxIndicator ? 0 : activeIndex + 1;
        } else {
            const indicatorEl = ev.target;
            if (
                !indicatorEl.matches(".carousel-indicators > *") ||
                indicatorEl.classList.contains("active")
            ) {
                return;
            }
            direction = indicatorEls.indexOf(indicatorEl);
        }

        // Slide the carousel
        if (this.services["website_edit"].applyAction) {
            const applySpec = { editingElement: this.el, params: { direction: direction } };
            this.services["website_edit"].applyAction("slideCarouselMultiple", applySpec);
        }
    }

    onResize() {
        const slidesEls = this.el.querySelectorAll(".carousel-item");
        const activeItemEl = this.el.querySelector(".carousel-item.active");
        const activeItemIndex = Array.from(slidesEls).indexOf(activeItemEl);

        // Replicate onResize from carousel_multiple.js but use the website_edit
        // service instead of window.Carousel.
        const currentDisplaySlides = Number(
            getComputedStyle(this.el).getPropertyValue("--carousel-multiple-items-per-slide")
        );
        if (this.env.isSmall) {
            this.carouselInnerEl.removeAttribute("style");
        } else if (currentDisplaySlides !== this.nbDisplayedSlides && activeItemIndex != 0) {
            // Reset the slider when the number of displayed slides changes and if we're not in the first slide.
            if (this.services["website_edit"].applyAction) {
                const applySpec = { editingElement: this.el, params: { direction: 0 } };
                this.services["website_edit"].applyAction("slideCarouselMultiple", applySpec);
            }
        }
        this.nbDisplayedSlides = currentDisplaySlides;
    }
}

registry.category("public.interactions.edit").add("website.carousel_multiple_edit", {
    Interaction: CarouselMultipleEdit,
});
