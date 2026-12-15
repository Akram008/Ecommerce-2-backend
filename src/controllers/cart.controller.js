import Cart from "../models/cart.model.js";
import Product from "../models/product.model.js";

const populateCart = (query) =>
  query.populate("user", "name email").populate("items.product", "name slug sku price images stock");

const findCartByUser = (userId) => populateCart(Cart.findOne({ user: userId }));

const sameItem = (item, productId, variantId) => {
  const itemProductId = item.product._id ? String(item.product._id) : String(item.product);
  const itemVariantId = item.variant ? String(item.variant) : null;
  const requestedVariantId = variantId ? String(variantId) : null;

  return itemProductId === String(productId) && itemVariantId === requestedVariantId;
};

const resolveLinePrice = (product, variantId) => {
  if (!variantId) return product.price;

  const variant = product.variants?.id(variantId);
  if (!variant) return null;

  return variant.price ?? product.price;
};

export const createCart = async (req, res) => {
  try {
    const user = req.user._id;
    const cart = await Cart.create({ user, items: [] });
    const populated = await populateCart(Cart.findById(cart._id));

    return res.status(201).json({
      message: "Cart created",
      cart: populated,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Cart already exists for this user" });
    }

    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to create cart" });
  }
};

export const getCart = async (req, res) => {
  try {
    const cart = await findCartByUser(req.user._id);

    if (!cart) {
      return res.status(404).json({ message: "Cart not found" });
    }

    return res.status(200).json({ cart });
  } catch (error) {
    return res.status(500).json({ message: "Failed to get cart" });
  }
};

export const addItemToCart = async (req, res) => {
  try {
    const user = req.user._id;
    const { product, variant, quantity = 1 } = req.body;
    const qty = Number(quantity);

    if (!product) {
      return res.status(400).json({ message: "product is required" });
    }

    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ message: "quantity must be a positive integer" });
    }

    const existingProduct = await Product.findById(product);
    if (!existingProduct) {
      return res.status(404).json({ message: "Product not found" });
    }

    const linePrice = resolveLinePrice(existingProduct, variant);
    if (linePrice === null) {
      return res.status(400).json({ message: "Variant not found for this product" });
    }

    let cart = await Cart.findOne({ user });
    if (!cart) {
      cart = await Cart.create({ user, items: [] });
    }

    const existingItem = cart.items.find((item) => sameItem(item, product, variant));
    if (existingItem) {
      existingItem.quantity += qty;
      existingItem.price = linePrice;
    } else {
      cart.items.push({
        product,
        variant: variant || null,
        quantity: qty,
        price: linePrice,
      });
    }

    await cart.save();
    const populated = await findCartByUser(user);

    return res.status(200).json({
      message: "Item added to cart",
      cart: populated,
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to add item to cart" });
  }
};

export const updateCartItem = async (req, res) => {
  try {
    const user = req.user._id;
    const { itemId, quantity } = req.body;
    const qty = Number(quantity);

    if (!itemId || quantity === undefined || quantity === "") {
      return res.status(400).json({ message: "itemId and quantity are required" });
    }

    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ message: "quantity must be a positive integer" });
    }

    const cart = await Cart.findOne({ user });
    if (!cart) {
      return res.status(404).json({ message: "Cart not found" });
    }

    const item = cart.items.id(itemId);
    if (!item) {
      return res.status(404).json({ message: "Cart item not found" });
    }

    item.quantity = qty;
    await cart.save();

    const populated = await findCartByUser(user);

    return res.status(200).json({
      message: "Cart item updated",
      cart: populated,
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to update cart item" });
  }
};

export const removeCartItem = async (req, res) => {
  try {
    const user = req.user._id;
    const { itemId } = req.body;

    if (!itemId) {
      return res.status(400).json({ message: "itemId is required" });
    }

    const cart = await Cart.findOne({ user });
    if (!cart) {
      return res.status(404).json({ message: "Cart not found" });
    }

    const item = cart.items.id(itemId);
    if (!item) {
      return res.status(404).json({ message: "Cart item not found" });
    }

    item.deleteOne();
    await cart.save();

    const populated = await findCartByUser(user);

    return res.status(200).json({
      message: "Cart item removed",
      cart: populated,
    });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to remove cart item" });
  }
};

export const clearCart = async (req, res) => {
  try {
    const userId = req.user._id;
    const cart = await Cart.findOne({ user: userId });

    if (!cart) {
      return res.status(404).json({ message: "Cart not found" });
    }

    cart.items = [];
    await cart.save();

    const populated = await findCartByUser(userId);

    return res.status(200).json({
      message: "Cart cleared",
      cart: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to clear cart" });
  }
};
