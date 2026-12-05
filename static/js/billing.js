(function () {
    "use strict";

    const form = document.getElementById("billing-form");
    if (!form) {
        return;
    }

    const itemsBody = document.getElementById("items-body");
    const rowTemplate = document.getElementById("item-row-template");
    const addButton = document.getElementById("add-item");
    const itemsInput = document.getElementById("items-json");
    const initialItemsElement = document.getElementById("initial-items");
    const savedCustomItemsElement = document.getElementById("saved-custom-items");
    const alertBox = document.getElementById("form-alert");
    const alertText = document.getElementById("form-alert-text");
    const summarySubtotal = document.getElementById("summary-subtotal");
    const summaryDiscount = document.getElementById("summary-discount");
    const summaryTotal = document.getElementById("summary-total");
    const summaryCount = document.getElementById("summary-count");

    const customModal = document.getElementById("custom-item-modal");
    const customNameInput = document.getElementById("custom-item-name");
    const customError = document.getElementById("custom-item-error");
    const customSaveButton = document.getElementById("save-custom-item");
    const addCustomButton = document.getElementById("add-custom-item");
    const closeCustomButton = document.getElementById("close-custom-item");
    const cancelCustomButton = document.getElementById("cancel-custom-item");

    const CUSTOM_OPTION = "__custom__";
    const STORAGE_KEY = "good-indian-textile-custom-items";

    const currency = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    let customRow = null;
    let previousItemName = "";
    let customItems = loadCustomItems();

    function roundMoney(value) {
        return Math.round((value + Number.EPSILON) * 100) / 100;
    }

    function roundPercent(value) {
        return Math.round((value + Number.EPSILON) * 100) / 100;
    }

    function formatMoney(value) {
        return currency.format(Number.isFinite(value) ? value : 0);
    }

    function field(row, name) {
        return row.querySelector('[data-field="' + name + '"]');
    }

    function discountMode(row) {
        const control = row.querySelector(".discount-control");
        return control && control.dataset.discountMode === "amount"
            ? "amount"
            : "percent";
    }

    function rowGross(row) {
        const quantity = Math.max(0, parseInt(field(row, "quantity").value, 10) || 0);
        const cost = Math.max(0, parseFloat(field(row, "cost").value) || 0);
        return roundMoney(quantity * cost);
    }

    function applyDiscountMode(row, mode) {
        const control = row.querySelector(".discount-control");
        if (!control) {
            return;
        }
        control.dataset.discountMode = mode;
        control.querySelectorAll("[data-mode-option]").forEach(function (button) {
            const active = button.dataset.modeOption === mode;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        control.querySelectorAll("[data-mode-input]").forEach(function (wrapper) {
            wrapper.hidden = wrapper.dataset.modeInput !== mode;
        });
    }

    function switchDiscountMode(row, mode) {
        if (discountMode(row) === mode) {
            return;
        }

        const gross = rowGross(row);
        const percentInput = field(row, "discount_percent");
        const amountInput = field(row, "discount_amount");

        if (mode === "amount") {
            const percent = Math.min(100, Math.max(0, parseFloat(percentInput.value) || 0));
            const amount = roundMoney((gross * percent) / 100);
            amountInput.value = amount !== 0 ? amount : "";
            percentInput.value = "";
        } else {
            const amount = Math.min(gross, Math.max(0, parseFloat(amountInput.value) || 0));
            const percent = gross > 0 ? roundPercent((amount * 100) / gross) : 0;
            percentInput.value = percent !== 0 ? percent : "";
            amountInput.value = "";
        }

        applyDiscountMode(row, mode);
        updateAll();
        (mode === "amount" ? amountInput : percentInput).focus();
    }

    function parseJson(value, fallback) {
        try {
            const parsed = JSON.parse(value || "");
            return parsed === null ? fallback : parsed;
        } catch (error) {
            return fallback;
        }
    }

    function loadCustomItems() {
        const serverItems = parseJson(savedCustomItemsElement.textContent, []);
        let storedItems = [];
        try {
            storedItems = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
        } catch (error) {
            storedItems = [];
        }

        const combined = [];
        const seen = new Set();
        [].concat(serverItems, storedItems).forEach(function (item) {
            if (typeof item !== "string") {
                return;
            }
            const clean = item.trim();
            if (!clean || clean === CUSTOM_OPTION) {
                return;
            }
            const key = clean.toLocaleLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                combined.push(clean);
            }
        });
        return combined;
    }

    function persistCustomItems() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customItems));
        } catch (error) {
            // The item still works for this bill when storage is unavailable.
        }
    }

    function findOption(select, itemName) {
        const key = itemName.toLocaleLowerCase();
        return Array.from(select.options).find(function (option) {
            return option.value.toLocaleLowerCase() === key;
        }) || null;
    }

    function addItemOption(select, itemName) {
        const existing = findOption(select, itemName);
        if (existing) {
            return { value: existing.value, added: false };
        }

        const customTrigger = select.querySelector('option[value="' + CUSTOM_OPTION + '"]');
        const option = new Option(itemName, itemName);
        if (customTrigger) {
            select.insertBefore(option, customTrigger);
        } else {
            select.appendChild(option);
        }
        return { value: itemName, added: true };
    }

    function applyCustomOptions(select) {
        customItems.forEach(function (itemName) {
            addItemOption(select, itemName);
        });
    }

    function setSelectValue(select, itemName) {
        const result = addItemOption(select, itemName);
        select.value = result.value;
        select.dataset.lastItemName = result.value;
    }

    function hideAlert() {
        alertBox.hidden = true;
        alertText.textContent = "";
    }

    function showAlert(message, target) {
        alertText.textContent = message;
        alertBox.hidden = false;
        alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
        if (target) {
            window.setTimeout(function () {
                target.focus();
            }, 230);
        }
    }

    function addRow(data) {
        const fragment = rowTemplate.content.cloneNode(true);
        const row = fragment.querySelector(".item-row");
        const values = data || {};
        const select = field(row, "item_name");

        applyCustomOptions(select);

        if (values.item_name) {
            setSelectValue(select, String(values.item_name));
        } else {
            const firstOption = Array.from(select.options).find(function (option) {
                return option.value !== CUSTOM_OPTION;
            });
            select.dataset.lastItemName = firstOption ? firstOption.value : "";
        }

        if (values.quantity !== undefined && values.quantity !== null) {
            field(row, "quantity").value = values.quantity;
        }
        if (values.cost !== undefined && values.cost !== null) {
            const cost = Number(values.cost);
            field(row, "cost").value = Number.isFinite(cost) && cost !== 0 ? cost : "";
        }

        const mode = values.discount_mode === "amount" ? "amount" : "percent";
        applyDiscountMode(row, mode);

        if (mode === "amount") {
            const rawAmount =
                values.discount_amount !== undefined
                    ? values.discount_amount
                    : values.discount;
            const amount = Number(rawAmount);
            field(row, "discount_amount").value =
                Number.isFinite(amount) && amount !== 0 ? roundMoney(amount) : "";
        } else {
            let percent = values.discount_percent;
            if (percent === undefined && values.discount !== undefined) {
                const quantity = Number(values.quantity) || 1;
                const cost = Number(values.cost) || 0;
                const discount = Number(values.discount) || 0;
                percent = quantity * cost > 0 ? (discount * 100) / (quantity * cost) : 0;
            }
            if (percent !== undefined && percent !== null) {
                const numericPercent = Number(percent);
                field(row, "discount_percent").value =
                    Number.isFinite(numericPercent) && numericPercent !== 0
                        ? roundPercent(numericPercent)
                        : "";
            }
        }

        itemsBody.appendChild(fragment);
        updateAll();
        return row;
    }

    function updateRow(row) {
        const quantityInput = field(row, "quantity");
        const costInput = field(row, "cost");
        const percentInput = field(row, "discount_percent");
        const amountInput = field(row, "discount_amount");
        const quantity = Math.max(0, parseInt(quantityInput.value, 10) || 0);
        const cost = Math.max(0, parseFloat(costInput.value) || 0);
        const gross = roundMoney(quantity * cost);
        const mode = discountMode(row);
        let discount = 0;
        let effectivePercent = 0;
        let percentInvalid = false;
        let amountInvalid = false;

        if (mode === "amount") {
            const amount = amountInput.value.trim() === "" ? 0 : parseFloat(amountInput.value);
            amountInvalid = !Number.isFinite(amount) || amount < 0 || amount > gross;
            discount = Math.min(gross, Math.max(0, roundMoney(Number.isFinite(amount) ? amount : 0)));
            effectivePercent = gross > 0 ? roundPercent((discount * 100) / gross) : 0;
        } else {
            const percent = percentInput.value.trim() === "" ? 0 : parseFloat(percentInput.value);
            percentInvalid = !Number.isFinite(percent) || percent < 0 || percent > 100;
            const effectivePercentValue = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
            discount = roundMoney((gross * effectivePercentValue) / 100);
            effectivePercent = effectivePercentValue;
        }

        const lineTotal = Math.max(0, roundMoney(gross - discount));

        percentInput.classList.toggle("input-error", percentInvalid);
        percentInput.setAttribute("aria-invalid", percentInvalid ? "true" : "false");
        amountInput.classList.toggle("input-error", amountInvalid);
        amountInput.setAttribute("aria-invalid", amountInvalid ? "true" : "false");

        row.querySelector("[data-line-total]").textContent = formatMoney(lineTotal);
        row.dataset.lineTotal = String(lineTotal);
        row.dataset.gross = String(gross);
        row.dataset.discount = String(discount);
        row.dataset.discountPercent = String(effectivePercent);
        row.dataset.quantity = String(quantity);
        row.dataset.cost = String(cost);
        row.dataset.discountInvalid = percentInvalid || amountInvalid ? "true" : "false";
    }

    function updateAll() {
        const rows = Array.from(itemsBody.querySelectorAll(".item-row"));
        let subtotal = 0;
        let discountTotal = 0;

        rows.forEach(function (row, index) {
            row.querySelector(".row-number").textContent = index + 1;
            updateRow(row);
            subtotal += Number(row.dataset.gross || 0);
            discountTotal += Number(row.dataset.discount || 0);
        });

        subtotal = roundMoney(subtotal);
        discountTotal = roundMoney(discountTotal);
        const total = Math.max(0, roundMoney(subtotal - discountTotal));

        summarySubtotal.textContent = formatMoney(subtotal);
        summaryDiscount.textContent = (discountTotal > 0 ? "− " : "") + formatMoney(discountTotal);
        summaryTotal.textContent = formatMoney(total);
        summaryCount.textContent = rows.length + (rows.length === 1 ? " item" : " items");
    }

    function resetRow(row) {
        const select = field(row, "item_name");
        const firstOption = Array.from(select.options).find(function (option) {
            return option.value !== CUSTOM_OPTION;
        });
        if (firstOption) {
            select.value = firstOption.value;
            select.dataset.lastItemName = firstOption.value;
        }
        field(row, "quantity").value = "1";
        field(row, "cost").value = "";
        field(row, "discount_percent").value = "";
        field(row, "discount_amount").value = "";
        applyDiscountMode(row, "percent");
        updateAll();
        field(row, "cost").focus();
    }

    function removeRow(button) {
        const row = button.closest(".item-row");
        const rows = itemsBody.querySelectorAll(".item-row");
        if (rows.length === 1) {
            resetRow(row);
            return;
        }
        row.remove();
        updateAll();
    }

    function validateItems() {
        const rows = Array.from(itemsBody.querySelectorAll(".item-row"));
        if (!rows.length) {
            return { valid: false, message: "Add at least one item to the bill." };
        }

        for (let index = 0; index < rows.length; index += 1) {
            const row = rows[index];
            const itemName = field(row, "item_name").value;
            const quantity = parseInt(field(row, "quantity").value, 10);
            const costField = field(row, "cost");
            const cost = parseFloat(costField.value);
            const percentField = field(row, "discount_percent");
            const percent = percentField.value.trim() === "" ? 0 : parseFloat(percentField.value);
            const amountField = field(row, "discount_amount");
            const amount = amountField.value.trim() === "" ? 0 : parseFloat(amountField.value);

            if (!itemName || itemName === CUSTOM_OPTION) {
                return { valid: false, message: "Choose an item for row " + (index + 1) + ".", target: field(row, "item_name") };
            }
            if (!Number.isFinite(quantity) || quantity < 1) {
                return { valid: false, message: "Quantity must be at least 1 for row " + (index + 1) + ".", target: field(row, "quantity") };
            }
            if (costField.value.trim() === "" || !Number.isFinite(cost) || cost < 0) {
                return { valid: false, message: "Enter a valid cost for row " + (index + 1) + ".", target: costField };
            }

            if (discountMode(row) === "amount") {
                const gross = roundMoney((Number.isFinite(cost) ? cost : 0) * quantity);
                if (!Number.isFinite(amount) || amount < 0) {
                    return { valid: false, message: "Enter a valid discount amount for row " + (index + 1) + ".", target: amountField };
                }
                if (amount > gross) {
                    return {
                        valid: false,
                        message: "Discount for row " + (index + 1) + " cannot be more than " + formatMoney(gross) + ".",
                        target: amountField,
                    };
                }
            } else if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
                return { valid: false, message: "Discount must be between 0% and 100% for row " + (index + 1) + ".", target: percentField };
            }
        }

        return { valid: true };
    }

    function collectItems() {
        return Array.from(itemsBody.querySelectorAll(".item-row")).map(function (row) {
            const mode = discountMode(row);
            return {
                item_name: field(row, "item_name").value,
                quantity: parseInt(field(row, "quantity").value, 10) || 1,
                cost: roundMoney(parseFloat(field(row, "cost").value) || 0),
                discount_mode: mode,
                discount_percent:
                    mode === "percent"
                        ? roundPercent(parseFloat(field(row, "discount_percent").value) || 0)
                        : 0,
                discount_amount:
                    mode === "amount"
                        ? roundMoney(parseFloat(field(row, "discount_amount").value) || 0)
                        : 0,
            };
        });
    }

    function hideCustomError() {
        customError.textContent = "";
        customError.hidden = true;
        customNameInput.classList.remove("input-error");
        customNameInput.removeAttribute("aria-invalid");
    }

    function showCustomError(message) {
        customError.textContent = message;
        customError.hidden = false;
        customNameInput.classList.add("input-error");
        customNameInput.setAttribute("aria-invalid", "true");
        customNameInput.focus();
    }

    function openCustomModal(row) {
        customRow = row || null;
        if (row) {
            const select = field(row, "item_name");
            previousItemName = select.dataset.lastItemName || select.options[0].value;
        } else {
            previousItemName = "";
        }
        customNameInput.value = "";
        hideCustomError();
        customModal.hidden = false;
        document.body.classList.add("modal-open");
        window.setTimeout(function () {
            customNameInput.focus();
        }, 40);
    }

    function closeCustomModal(revertSelection) {
        if (customRow && revertSelection) {
            const select = field(customRow, "item_name");
            select.value = previousItemName;
            select.dataset.lastItemName = previousItemName;
            updateAll();
        }
        customModal.hidden = true;
        document.body.classList.remove("modal-open");
        customRow = null;
        previousItemName = "";
    }

    function saveCustomItem() {
        const itemName = customNameInput.value.trim().replace(/\s+/g, " ");
        if (!itemName) {
            showCustomError("Enter a name for the new item.");
            return;
        }
        if (itemName.length > 60) {
            showCustomError("Item name must be 60 characters or less.");
            return;
        }
        if (itemName === CUSTOM_OPTION) {
            showCustomError("Please use a different item name.");
            return;
        }

        const targetRow = customRow || addRow();
        const select = field(targetRow, "item_name");
        const alreadyExists = Boolean(findOption(select, itemName));
        const result = addItemOption(select, itemName);

        document.querySelectorAll('[data-field="item_name"]').forEach(function (otherSelect) {
            addItemOption(otherSelect, itemName);
        });

        if (!alreadyExists && !customItems.some(function (item) {
            return item.toLocaleLowerCase() === itemName.toLocaleLowerCase();
        })) {
            customItems.push(itemName);
            persistCustomItems();
        }

        select.value = result.value;
        select.dataset.lastItemName = result.value;
        customModal.hidden = true;
        document.body.classList.remove("modal-open");
        customRow = null;
        previousItemName = "";
        updateAll();
        targetRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        select.focus();
    }

    addButton.addEventListener("click", function () {
        const row = addRow();
        if (row) {
            field(row, "cost").focus();
            row.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    });

    addCustomButton.addEventListener("click", function () {
        openCustomModal(null);
    });

    itemsBody.addEventListener("input", function (event) {
        if (event.target.matches("[data-field]")) {
            hideAlert();
            updateAll();
        }
    });

    itemsBody.addEventListener("change", function (event) {
        if (event.target.matches('[data-field="item_name"]')) {
            if (event.target.value === CUSTOM_OPTION) {
                openCustomModal(event.target.closest(".item-row"));
                return;
            }
            event.target.dataset.lastItemName = event.target.value;
        }
        if (event.target.matches("[data-field]")) {
            updateAll();
        }
    });

    itemsBody.addEventListener("click", function (event) {
        const modeButton = event.target.closest("[data-mode-option]");
        if (modeButton) {
            switchDiscountMode(
                modeButton.closest(".item-row"),
                modeButton.dataset.modeOption === "amount" ? "amount" : "percent"
            );
            return;
        }

        const removeButton = event.target.closest(".remove-item");
        if (removeButton) {
            removeRow(removeButton);
        }
    });

    closeCustomButton.addEventListener("click", function () {
        closeCustomModal(true);
    });

    cancelCustomButton.addEventListener("click", function () {
        closeCustomModal(true);
    });

    customModal.addEventListener("click", function (event) {
        if (event.target === customModal) {
            closeCustomModal(true);
        }
    });

    customNameInput.addEventListener("input", hideCustomError);

    customNameInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            event.preventDefault();
            saveCustomItem();
        }
    });

    customSaveButton.addEventListener("click", saveCustomItem);

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && !customModal.hidden) {
            closeCustomModal(true);
        }
    });

    form.addEventListener("submit", function (event) {
        const validation = validateItems();

        if (!form.checkValidity()) {
            event.preventDefault();
            form.reportValidity();
            return;
        }

        if (!validation.valid) {
            event.preventDefault();
            showAlert(validation.message, validation.target);
            return;
        }

        updateAll();
        itemsInput.value = JSON.stringify(collectItems());
    });

    let initialItems = [];
    try {
        initialItems = JSON.parse(initialItemsElement.textContent || "[]");
    } catch (error) {
        initialItems = [];
    }

    if (Array.isArray(initialItems) && initialItems.length) {
        initialItems.forEach(function (item) {
            addRow(item);
        });
    } else {
        addRow();
    }
})();
