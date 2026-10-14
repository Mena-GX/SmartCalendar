import React, { useState } from 'react';
import {
  Alert,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';

import { useAuth } from './AuthContext';

export default function LoginScreen({ onSignUp, onSkip }) {
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      Alert.alert(
        'Missing Information',
        'Please enter your email and password.'
      );
      return;
    }

    try {
      setSigningIn(true);
      await signIn(email.trim(), password);
    } catch (error) {
      Alert.alert('Sign In Failed', error.message);
      setSigningIn(false);
    }
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.container}>
        {/* App title */}
        <Text style={styles.title}>Smart Calendar</Text>

        {/* Login heading */}
        <Text style={styles.subtitle}>Login to your Account</Text>

        {/* Email input */}
        <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#777"
            value={email}
            onChangeText={setEmail}
            autoComplete="email"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
        />

        {/* Password input */}
        <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#777"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={handleSignIn}
        />

        {/* Sign in button */}
        <Pressable
            style={[styles.signInButton, signingIn && styles.disabled]}
            onPress={handleSignIn}
            disabled={signingIn}
            accessibilityRole="button"
        >
            <Text style={styles.signInText}>
                {signingIn ? 'Signing In...' : 'Sign In'}
            </Text>
        </Pressable>

        {/* Google login placeholder */}
        <Text style={styles.orText}>or sign in with</Text>

        <Pressable style={styles.googleButton}>
            <Text style={styles.googleText}>G</Text>
        </Pressable>

        {/* Skip for now */}
        <Pressable
          onPress={onSkip}
          style={styles.skipButton}
          accessibilityRole="button"
        >
          <Text style={styles.skipText}>Skip for Now</Text>
        </Pressable>

        {/* Sign Up navigation */}
        <Pressable
          onPress={onSignUp}
          style={{ alignItems: 'center', marginTop: 18 }}
        >
          <Text style={{ fontSize: 15, color: '#333' }}>
            Don't have an account?{' '}
            <Text
              style={{
                fontWeight: '700',
                textDecorationLine: 'underline',
              }}
            >
              Sign Up
            </Text>
          </Text>
        </Pressable>
        </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  // Main screen
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    paddingHorizontal: 35,
  },

  // App name
  title: {
    fontSize: 34,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
  },

  // Login text
  subtitle: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 30,
  },

  // Email and password boxes
  input: {
    borderWidth: 1,
    borderColor: '#222',
    backgroundColor: '#eeeeee',
    padding: 15,
    fontSize: 16,
    marginBottom: 12,
  },

  // Sign in button
  signInButton: {
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 25,
    padding: 14,
    alignItems: 'center',
    marginTop: 10,
  },

  signInText: {
    fontSize: 18,
    fontWeight: '600',
  },

  // Divider text
  orText: {
    textAlign: 'center',
    marginTop: 30,
    marginBottom: 15,
    fontSize: 16,
  },

  // Google placeholder button
  googleButton: {
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 10,
    width: 55,
    height: 55,
    justifyContent: 'center',
    alignItems: 'center',
  },

  googleText: {
    fontSize: 28,
    fontWeight: 'bold',
  },

  disabled: {
    opacity: 0.5,
  },

  skipButton: {
  alignItems: 'center',
  marginTop: 20,
  paddingVertical: 10,
},

skipText: {
  fontSize: 15,
  color: '#777',
  textDecorationLine: 'underline',
},
});