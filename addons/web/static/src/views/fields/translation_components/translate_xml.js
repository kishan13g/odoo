import { useRef, useState } from "@web/owl2/utils";
import { Component, onMounted, onWillStart, xml } from "@odoo/owl";
import { browser } from "@web/core/browser/browser";
import { Dialog } from "@web/core/dialog/dialog";
import { localization } from "@web/core/l10n/localization";
import { rpc } from "@web/core/network/rpc";
import { user } from "@web/core/user";
import { useOwnedDialogs } from "@web/core/utils/hooks";
import { useDebounced } from "@web/core/utils/timing";

function buildKey(...args) {
    return args.join("_");
}

function smoothStickyTop(stickyClass, ref) {
    let isScrolling = false;
    let oldScrollTop = 0;
    const initialScrollTop = 0;
    let lastScrollTop = 0;
    return () => {
        const el = ref.el;
        if (isScrolling || !el) {
            return;
        }
        isScrolling = true;
        browser.requestAnimationFrame(() => (isScrolling = false));

        const scrollTop = el.offsetParent.scrollTop;
        const delta = Math.round(scrollTop - oldScrollTop);

        if (scrollTop > initialScrollTop) {
            // Beneath initial position => sticky display
            el.classList.add(stickyClass);
            if (delta <= 0) {
                // Going up | not moving
                lastScrollTop = Math.min(0, lastScrollTop - delta);
            } else {
                // Going down
                lastScrollTop = Math.max(-el.offsetHeight, -el.offsetTop - delta);
            }
            el.style.top = `${lastScrollTop}px`;
        } else {
            // Above initial position => standard display
            el.classList.remove(stickyClass);
            lastScrollTop = 0;
        }
        oldScrollTop = scrollTop;
    };
}

const childrenLoopTemplate = xml`
<t t-foreach="node.childNodes" t-as="c" t-key="c_index" >
    <t t-if="c.nodeType === 1" t-call="{{ this.nodeTemplate }}">
        <t t-set="node" t-value="c" />
    </t>
    <t t-if="c.nodeType === 3" ><t t-out="c.textContent" /></t>
</t>
`;

const attributeTemplate = xml`
<span class="o-att">
    <span class="o-att-name" t-out="attribute[0]" />="<span class="o-att-value" t-out="attribute[1]"/>"
</span>
`;

const translateNodeTemplate = xml`<input t-att="getTranslateAttributes(node)" t-att-value="node.innerHTML" class="ps-1" />`;

const nodeTemplate = xml`
<t t-set="renderMode" t-value="this._renderMode(node)" />
<li t-if="renderMode === 'nodeTemplate'" class="text-nowrap">
    <span class="text-muted">
        <span class="o-tag-name">&lt;<t t-out="node.tagName" /> </span>
        <t t-foreach="node.getAttributeNames()" t-as="attname" t-key="attname" >
            <t t-call="${attributeTemplate}">
                <t t-set="attribute" t-value="[attname, node.getAttribute(attname)]" />
            </t>
        </t>
        <span>&gt;</span>
    </span>
    <ul class="o-node-list">
        <t t-call="${childrenLoopTemplate}" />
    </ul>
</li>
<t t-elif="renderMode === 'translateNode'">
    <t t-call="${translateNodeTemplate}" />
</t>
<t t-else="">
    <t t-call="${childrenLoopTemplate}" />
</t>
`;

const LOCAL_STORAGE_PREFERRED_LANG_KEY = "web_studio.preferred.lang.to";
export class TranslateXml extends Component {
    static template = "web.TranslateXml";
    static props = {
        changeDialogState: Function,
        save: Function,
        load: Function,
    };

    nodeTemplate = nodeTemplate;

    setup() {
        const prefLang = browser.localStorage.getItem(LOCAL_STORAGE_PREFERRED_LANG_KEY);
        this.langs = [prefLang, user.context.lang].filter(Boolean);
        this.state = useState({
            lang: this.langs[0],
        });
        this.onInput = useDebounced(this.onInput.bind(this), "animationFrame");
        this.root = useRef("root");
        this.langButtonsRef = useRef("langButtons");
        this.onScroll = smoothStickyTop("position-sticky", this.langButtonsRef);

        onWillStart(() => this.load(null, this.state.lang));
        onMounted(() => {
            this.props.changeDialogState({
                save: this.save.bind(this),
            });
        });
    }

    get translationMap() {
        if (this._translationMap) {
            return this._translationMap;
        }
        this._translationMap = new Map();
        return this._translationMap;
    }

    async load(data, lang) {
        if (!data) {
            data = await this.props.load({ lang });
        }
        data.xml = new DOMParser().parseFromString(data.xmlValue, "application/xml");
        this._translationMap = null;
        let baseLang;
        const availableLangs = [];
        for (const lang in data.languages) {
            if (data.languages[lang].is_base) {
                baseLang = lang;
            } else {
                availableLangs.push(lang);
            }
        }
        this.state.baseLang = baseLang;
        this.state.lang = lang && availableLangs.includes(lang) ? lang : availableLangs[0];
        browser.localStorage.setItem(LOCAL_STORAGE_PREFERRED_LANG_KEY, this.state.lang);
        Object.assign(this.state, data);
    }

    computeInputWidth(value) {
        // See the stylesheet for this component
        // this will be cast as a value in `ch`
        return Math.max(value.length, 10);
    }

    onInput(ev) {
        const target = ev.target;
        if (target.hasAttribute("data-oe-translation-state")) {
            const attributesData = [
                "data-oe-model",
                "data-oe-id",
                "data-oe-field",
                "data-oe-translation-source-sha",
            ];
            const itemKey = buildKey(
                ...attributesData.map((attName) => target.getAttribute(attName))
            );
            let translateItem = this.translationMap.get(itemKey, null);
            if (!translateItem) {
                translateItem = Object.fromEntries(
                    attributesData.map((attName) => [
                        attName.slice(8),
                        target.getAttribute(attName),
                    ])
                );
                this.translationMap.set(itemKey, translateItem);
            }
            translateItem.value = target.value;

            target.dataset.oeTranslationState = "translated";
            target.dataset.width = this.computeInputWidth(target.value);
            this.props.changeDialogState({ canSave: true });
        }
    }

    async changeLang(lang) {
        await this.load(null, lang);
        this.props.changeDialogState({ canSave: false });
    }

    async save(nextLang) {
        function getOrSet(obj, key) {
            if (!(key in obj)) {
                obj[key] = {};
            }
            return obj[key];
        }

        const saveObj = {};
        for (const item of this.translationMap.values()) {
            const model = getOrSet(saveObj, item.model);
            const resource = getOrSet(model, item.id);
            const fieldShas = getOrSet(resource, item.field);
            fieldShas[item["translation-source-sha"]] = item.value;
        }
        const data = await this.props.save(saveObj, this.state.lang, nextLang);
        this.load(data);
        this.props.changeDialogState({ canSave: false });
    }

    getTranslateAttributes(node) {
        const obj = Object.fromEntries(
            node.getAttributeNames().map((attName) => [attName, node.getAttribute(attName)])
        );
        obj["data-width"] = this.computeInputWidth(node.innerHTML);
        return obj;
    }

    _renderMode(node) {
        if (node.getAttribute("data-oe-translation-state")) {
            if (!node.querySelector("[data-oe-translation-state]")) {
                return "translateNode";
            } else {
                return null;
            }
        }
        return "nodeTemplate";
    }
}

export class TranslateXmlDialog extends Component {
    static props = {
        close: Function,
        save: Function,
        load: Function,
    };
    static components = { Dialog, TranslateXml };
    static template = "web.TranslateXmlDialog";
    setup() {
        this.state = useState({
            canSave: false,
        });
    }

    onChangeState(state = {}) {
        Object.assign(this.state, state);
    }

    async saveAndClose() {
        await this.state.save();
        this.props.close();
    }
}

export class TranslationButton extends Component {
    static template = "web.TranslationButton";
    static props = {
        resId: Number,
        resModel: String,
        fieldName: String,
        //translateMode: { validate: (mode) => ["arch", "combined_arch"].includes(mode) },
    };

    setup() {
        this.addDialog = useOwnedDialogs();
    }

    get isMultiLang() {
        return localization.multiLang;
    }
    get lang() {
        return new Intl.Locale(user.lang).language.toUpperCase();
    }
    async onClick() {
        const load = async ({ lang }) => {
            const data = await rpc("web/webclient/get_translation_for_field", {
                res_id: this.props.resId,
                res_model: this.props.resModel,
                target_lang: lang,
            });
            data.xmlValue = data.xml_value;
            delete data.xml_value;
            return data;
        };

        const save = async (saveObj, currentLang, nextLang) => {
            const data = await rpc("/web_studio/save_view_translations", {
                view_id: this.props.resId,
                data: saveObj,
                current_lang: currentLang,
                read_next: {
                    lang: nextLang,
                    translate_mode: this.props.translateMode,
                },
            });
            data.xmlValue = data.xml_value;
            delete data.xml_value;
            return data;
        };
        this.addDialog(TranslateXmlDialog, {
            load,
            save,
        });
    }
}
