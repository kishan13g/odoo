import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";
import { redirect } from "@web/core/utils/urls";

export function sendRequest(route, params) {
    function _addInput(form, name, value) {
        const param = document.createElement("input");
        param.setAttribute("type", "hidden");
        param.setAttribute("name", name);
        param.setAttribute("value", value);
        form.appendChild(param);
    }

    const form = document.createElement("form");
    form.setAttribute("action", route);
    form.setAttribute("method", params.method || "POST");
    // This is an exception for the 404 page create page button, in backend we
    // want to open the response in the top window not in the iframe.
    if (params.forceTopWindow) {
        form.setAttribute("target", "_top");
    }

    if (odoo.csrf_token) {
        _addInput(form, "csrf_token", odoo.csrf_token);
    }

    for (const key in params) {
        const value = params[key];
        if (Array.isArray(value) && value.length) {
            for (const val of value) {
                _addInput(form, key, val);
            }
        } else {
            _addInput(form, key, value);
        }
    }

    document.body.appendChild(form);
    form.submit();
}
export class PostLink extends Interaction {
    static selector = ".post_link";
    dynamicSelectors = {
        ...this.dynamicSelectors,
        // Distinguish _root according to node type.
        _select: () => this.el.matches("select") && this.el,
        _nonSelect: () => !this.el.matches("select") && this.el,
    };
    dynamicContent = {
        _root: {
            "t-att-class": () => ({
                o_post_link_js_loaded: true,
            }),
        },
        _nonSelect: {
            "t-on-click.prevent": this.onClickPost,
        },
        _select: {
            // In some browsers the click event is triggered when opening the select.
            "t-on-change.prevent": this.onClickPost,
        },
    };

    onClickPost() {
        const data = {};
        for (const [key, value] of Object.entries(this.el.dataset)) {
            if (key.startsWith("post_")) {
                data[key.slice(5)] = value;
            }
        }
        sendRequest(this.el.dataset.post || this.el.href || this.el.value, data);
    }
}

function _appendParam(params, name, value) {
    if (value === undefined || value === null || value === "") {
        return;
    }
    params.append(name, value);
}

function _normalizeJobsMobileFilterParams(params) {
    if (params.has("is_remote")) {
        params.delete("country_id");
        params.delete("office_id");
        params.delete("all_countries");
        params.delete("all_offices");
    }
    if (params.has("country_id")) {
        params.delete("all_countries");
    }
    if (params.has("office_id")) {
        params.delete("all_offices");
    }
    if (params.has("department_id")) {
        params.delete("is_other_department");
        params.delete("all_departments");
    } else if (params.has("is_other_department")) {
        params.delete("all_departments");
    }
    if (params.has("employee_type_id")) {
        params.delete("is_untyped");
        params.delete("all_employment_types");
    } else if (params.has("is_untyped")) {
        params.delete("all_employment_types");
    }
    if (params.has("industry_id")) {
        params.delete("is_industry_untyped");
        params.delete("all_industries");
    } else if (params.has("is_industry_untyped")) {
        params.delete("all_industries");
    }
}

function _collectMobileFilterParams(form) {
    const params = new URLSearchParams();
    const attributeValues = new Map();
    const tagValues = [];
    const routePath = new URL(form.action || window.location.pathname, window.location.origin)
        .pathname;
    for (const element of Array.from(form.elements)) {
        if (!element.name || element.disabled) {
            continue;
        }
        const name = element.name;
        const type = element.type;
        const tagName = element.tagName.toLowerCase();
        if ((type === "checkbox" || type === "radio") && !element.checked) {
            continue;
        }
        if (routePath.startsWith("/jobs") && type === "radio" && element.dataset.filterRole) {
            if (element.dataset.filterRole !== "all" && element.dataset.queryName) {
                _appendParam(
                    params,
                    element.dataset.queryName,
                    element.dataset.queryValue || element.value
                );
            }
            continue;
        }
        if (name === "attribute_value") {
            const [attributeId, attributeValueId] = element.value.split("-");
            if (!attributeId || !attributeValueId) {
                continue;
            }
            const values = attributeValues.get(attributeId) || [];
            values.push(attributeValueId);
            attributeValues.set(attributeId, values);
            continue;
        }
        if (name === "tags") {
            const value = element.dataset.slug || element.value;
            tagValues.push(value);
            continue;
        }
        if (element.type === "range" && element.multiple) {
            const minName = element.dataset.minName;
            const maxName = element.dataset.maxName;
            if (minName && maxName && element.valueLow != null && element.valueHigh != null) {
                params.set(minName, element.valueLow);
                params.set(maxName, element.valueHigh);
            }
            continue;
        }
        if (tagName === "select") {
            if (element.multiple) {
                for (const option of element.selectedOptions) {
                    if (option.value) {
                        params.append(name, option.value);
                    }
                }
                continue;
            }
        }
        _appendParam(params, name, element.value);
    }
    if (tagValues.length) {
        const route = form.action || window.location.pathname;
        const routePath = new URL(route, window.location.origin).pathname;
        if (routePath.startsWith("/shop")) {
            params.set("tags", `[${tagValues.join(",")}]`);
        } else {
            params.set("tags", tagValues.join(","));
        }
    }
    for (const [attributeId, values] of attributeValues.entries()) {
        const uniqueValues = [...new Set(values)];
        if (uniqueValues.length) {
            params.append("attribute_values", `${attributeId}-${uniqueValues.join(",")}`);
        }
    }
    if (routePath.startsWith("/jobs")) {
        _normalizeJobsMobileFilterParams(params);
    }
    return params;
}

function _clearMobileFilterForm(form) {
    for (const element of Array.from(form.elements)) {
        if (!element.name || element.disabled) {
            continue;
        }
        if (element.type === "hidden") {
            continue;
        }
        if (element.type === "checkbox" || element.type === "radio") {
            element.checked = false;
        } else if (element.type === "range" && element.multiple) {
            if (element.min !== undefined && element.max !== undefined) {
                element.valueLow = parseFloat(element.min);
                element.valueHigh = parseFloat(element.max);
            }
        } else if (element.tagName.toLowerCase() === "select") {
            element.selectedIndex = 0;
        } else {
            element.value = "";
        }
    }
}

function _buildFilterUrl(route, params) {
    const url = new URL(route, window.location.origin);
    const routePath = url.pathname;
    url.searchParams.delete("tags");
    url.searchParams.delete("attribute_values");
    if (routePath.startsWith("/slides") && params.has("tags")) {
        const tagParam = params.get("tags");
        params.delete("tags");
        url.pathname = `/slides/tag/${tagParam}`;
    } else if (routePath.startsWith("/event") && params.has("tags")) {
        const tagParam = params.get("tags");
        params.delete("tags");
        url.pathname = `/event/tags/${tagParam}`;
    }
    for (const [name, value] of params.entries()) {
        url.searchParams.append(name, value);
    }
    return `${url.pathname}${url.search}`;
}

export class PostMobileLink extends Interaction {
    static selector = ".post_mobile_link";
    dynamicSelectors = {
        ...this.dynamicSelectors,
        _nonSelect: () => !this.el.matches("select") && this.el,
    };
    dynamicContent = {
        _root: {
            "t-att-class": () => ({
                o_post_mobile_link_js_loaded: true,
            }),
        },
        _nonSelect: {
            "t-on-click.prevent": this.onClickMobile,
        },
    };

    onClickMobile() {
        let form = this.el.closest("form");
        if (!form) {
            const offcanvas = this.el.closest(".o_website_offcanvas, .offcanvas");
            form = offcanvas?.querySelector("form");
        }
        if (!form) {
            return;
        }
        const action = this.el.dataset.post || form.action || window.location.pathname;
        if (this.el.dataset.filterAction === "clear") {
            _clearMobileFilterForm(form);
        }
        const params = _collectMobileFilterParams(form);
        const url = _buildFilterUrl(action, params);
        console.log("Collected params:", params);
        console.log("Built URL:", url);
        redirect(url);
    }
}

registry.category("public.interactions").add("website.post_link", PostLink);
registry.category("public.interactions").add("website.post_mobile_link", PostMobileLink);
